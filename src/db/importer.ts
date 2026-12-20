import { z } from 'zod';

/**
 * Masks Pakistani CNIC (xxxxx-xxxxxxx-x -> *****-*******-1)
 */
export function maskCnic(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return '*****';
  return `*****-*******-${digits.slice(-1)}`;
}

/**
 * Masks NTN tax identifiers (1234567-8 -> NTN-****-78)
 */
export function maskNtn(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '');
  if (cleaned.length < 3) return 'NTN-****';
  return `NTN-****-${cleaned.slice(-2)}`;
}

/**
 * Normalizes and validates Pakistani phone numbers while masking middle digits.
 */
export function normalizeAndMaskPkPhone(raw?: string): { valid: boolean; masked: string } {
  if (!raw) return { valid: false, masked: 'UNPROVIDED' };
  const digits = raw.replace(/\D/g, '');
  // Accept 03XXXXXXXXX (11 digits) or 923XXXXXXXXX (12 digits) or landline 0XX-XXXXXXX (10 digits)
  const isMobile =
    (digits.length === 11 && digits.startsWith('03')) ||
    (digits.length === 12 && digits.startsWith('923'));
  const isLandline = digits.length >= 10 && digits.length <= 12 && (digits.startsWith('0') || digits.startsWith('92'));

  if (!isMobile && !isLandline) {
    return { valid: false, masked: 'INVALID_PK_PHONE' };
  }
  const normalized = digits.startsWith('92') ? `+${digits}` : `+92${digits.slice(1)}`;
  const masked = `${normalized.slice(0, 5)}-XXXX-${normalized.slice(-3)}`;
  return { valid: true, masked };
}

export const importRowSchema = z.object({
  agency_code: z.string().trim().min(2).max(40),
  brand_name: z.string().trim().min(2).max(160),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(120),
  property_title: z.string().trim().min(3).max(200),
  category: z.enum(['APARTMENT', 'HOUSE', 'COMMERCIAL', 'RETAIL', 'PLOT', 'WAREHOUSE', 'SHOWROOM']),
  listing_mode: z.enum(['RENT', 'SALE', 'BOTH']),
  price_pkr: z.coerce.number().positive().max(50000000000),
  cnic: z.string().optional(),
  ntn: z.string().optional(),
  phone: z.string().optional(),
  source_name: z.string().trim().max(80).default('VERIFIED_UPLOAD'),
});

export interface SanitizedImportRecord {
  agency_code: string;
  brand_name: string;
  province: string;
  city: string;
  colony: string;
  property_title: string;
  category: string;
  listing_mode: string;
  price_pkr: number;
  cnic_masked: string | null;
  ntn_masked: string | null;
  phone_masked: string;
  phone_valid: boolean;
  source_name: string;
  is_synthetic: false;
}

export interface ImportPreviewResult {
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  rejectedCount: number;
  accepted: SanitizedImportRecord[];
  errors: Array<{ row: number; reason: string }>;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function processBulkImport(rawInput: string, format: 'csv' | 'json', sourceName = 'VERIFIED_UPLOAD'): ImportPreviewResult {
  let rows: Record<string, unknown>[] = [];
  const errors: Array<{ row: number; reason: string }> = [];

  try {
    if (format === 'json') {
      const parsed = JSON.parse(rawInput);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } else {
      const lines = rawInput
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        return {
          totalRows: 0,
          validCount: 0,
          duplicateCount: 0,
          rejectedCount: 1,
          accepted: [],
          errors: [{ row: 1, reason: 'CSV must include a header row and at least one data row.' }],
        };
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] ?? '';
        });
        rows.push(obj);
      }
    }
  } catch (err) {
    return {
      totalRows: 0,
      validCount: 0,
      duplicateCount: 0,
      rejectedCount: 1,
      accepted: [],
      errors: [{ row: 1, reason: err instanceof Error ? err.message : 'Unable to parse input payload.' }],
    };
  }

  const seenKeys = new Set<string>();
  const accepted: SanitizedImportRecord[] = [];
  let duplicateCount = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const parsed = importRowSchema.safeParse({
      ...row,
      category: typeof row.category === 'string' ? row.category.toUpperCase() : row.category,
      listing_mode: typeof row.listing_mode === 'string' ? row.listing_mode.toUpperCase() : row.listing_mode,
      source_name: row.source_name || sourceName,
    });

    if (!parsed.success) {
      errors.push({
        row: rowNumber,
        reason: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      return;
    }

    const d = parsed.data;
    const dedupeKey = `${d.agency_code.toLowerCase()}::${d.city.toLowerCase()}::${d.property_title.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) {
      duplicateCount++;
      errors.push({ row: rowNumber, reason: 'Duplicate agency + city + property_title entry skipped.' });
      return;
    }
    seenKeys.add(dedupeKey);

    const phone = normalizeAndMaskPkPhone(d.phone);
    accepted.push({
      agency_code: d.agency_code,
      brand_name: d.brand_name,
      province: d.province,
      city: d.city,
      colony: d.colony,
      property_title: d.property_title,
      category: d.category,
      listing_mode: d.listing_mode,
      price_pkr: d.price_pkr,
      cnic_masked: maskCnic(d.cnic),
      ntn_masked: maskNtn(d.ntn),
      phone_masked: phone.masked,
      phone_valid: phone.valid,
      source_name: d.source_name,
      is_synthetic: false,
    });
  });

  return {
    totalRows: rows.length,
    validCount: accepted.length,
    duplicateCount,
    rejectedCount: errors.length - duplicateCount,
    accepted,
    errors,
  };
}
