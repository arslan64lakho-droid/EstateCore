import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import {
  extractToken,
  hashPassword,
  listActiveSessions,
  maskIp,
  RBAC_MATRIX,
  requireAuth,
  requireRoles,
  resolveScopedAgencyId,
  revokeAllUserSessions,
  revokeSessionByJti,
  revokeToken,
  setUserStatusResolver,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth';
import {
  enrichAgencyPublic,
  enrichFlagshipProperty,
  getAgencyByIdPublic,
  getCatalogPropertyById,
  queryAllPublicListings,
  TOTAL_CATALOG_PROPERTIES,
} from './server/data/catalog';
import {
  appendAuditLog,
  CORE_MEDIA,
  db,
  DEMO_SANDBOX_HINT,
  DEMO_USERS_PUBLIC,
  findNearestTechnician,
  generateSyntheticAgencyAt,
  haversineDistanceKm,
  PAKISTAN_GEOGRAPHY,
  recomputeBuyerTotal,
  TOTAL_SYNTHETIC_AGENCIES,
  VALID_LEASE_TRANSITIONS,
} from './server/data/store';
import { runEstateCopilot } from './server/gemini';
import {
  type BuyerRecord,
  LeaseStatus,
  LedgerEntryType,
  ListingMode,
  type OwnershipStatus,
  type PaymentStatus,
  PropertyCategory,
  type PropertyTransactionRecord,
  type SourcePlatform,
  TicketPriority,
  TicketStatus,
  UserRole,
} from './server/types';
import { normalizeAndMaskPkPhone, processBulkImport } from './src/db/importer';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Keep live role/active status synced into requireAuth checks
setUserStatusResolver((userId) => {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  return {
    isActive: user.isActive,
    role: user.role,
    agencyId: user.agencyId,
    fullName: user.fullName,
  };
});

// Safe URL validator for documents & media (rejects javascript:/data: schemes)
function isSafeExternalOrRelativeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// Trust reverse proxy headers inside cloud / iframe environments
app.set('trust proxy', 1);

// Security headers via Helmet (compatible with AI Studio preview iframe, Google Maps 3D & Google OAuth)
app.use(
  helmet({
    contentSecurityPolicy: isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            imgSrc: [
              "'self'",
              'data:',
              'blob:',
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
              'https://*.ggpht.com',
              'https://*.googleusercontent.com',
            ],
            scriptSrc: [
              "'self'",
              "'unsafe-inline'",
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
              'https://accounts.google.com',
              'https://apis.google.com',
            ],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
            fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
            connectSrc: [
              "'self'",
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
              'https://*.google.com',
              'https://accounts.google.com',
              'https://identitytoolkit.googleapis.com',
              'https://securetoken.googleapis.com',
              'https://firestore.googleapis.com',
              'https://*.firebaseapp.com',
            ],
            workerSrc: ["'self'", 'blob:'],
            frameSrc: [
              "'self'",
              'https://*.google.com',
              'https://accounts.google.com',
              'https://*.firebaseapp.com',
            ],
            frameAncestors: ["'self'", 'https://*.google.com', 'https://*.run.app'],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    frameguard: false,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Security response headers (defense-in-depth alongside Helmet and vercel.json)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), usb=()');
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Simple in-memory rate limiter with periodic stale-bucket cleanup
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKETS = 10_000;
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (rateBuckets.size > MAX_RATE_BUCKETS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    const key = `${req.ip}:${req.path}`;
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count++;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
    next();
  };
}

// Strict cache & content-type headers for API responses
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Safe CSV cell escaping against formula injection
function safeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (neutralized.includes(',') || neutralized.includes('"') || neutralized.includes('\n')) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

// --- HEALTH & METADATA ---
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'EstateOS API',
    databaseMode: process.env.DATABASE_URL ? 'postgresql-configured' : 'in-memory-demo-store',
    aiCopilotConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    mapsKeyConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim()),
    syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES,
    totalCatalogProperties: db.properties.length + TOTAL_CATALOG_PROPERTIES,
    timestamp: new Date().toISOString(),
  });
});

// --- PUBLIC FOUNDER PROFILE (editable strictly by SUPER_ADMIN) ---
const founderProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  role: z.string().trim().min(2).max(180),
  tagline: z.string().trim().min(2).max(500),
  badges: z.array(z.string().trim().max(60)).max(10).optional(),
  story: z.string().trim().min(2).max(4000),
  location: z.string().trim().min(2).max(140),
  university: z.string().trim().max(220).optional(),
  visionTitle: z.string().trim().max(160).optional(),
  visionText: z.string().trim().max(1000).optional(),
  missionTitle: z.string().trim().max(160).optional(),
  missionText: z.string().trim().max(1000).optional(),
  quote: z.string().trim().max(800).optional(),
  githubUrl: z.string().trim().max(300).optional(),
  contactEmail: z.string().trim().max(180).optional(),
  techStack: z.array(z.string().trim().max(60)).max(30).optional(),
  photoUrl: z
    .string()
    .min(1)
    .max(450_000)
    .refine(
      (val) =>
        val.startsWith('/assets/') ||
        val.startsWith('https://') ||
        /^data:image\/(jpeg|jpg|png|webp);base64,/.test(val),
      'Invalid founder portrait format.'
    ),
});

let founderProfileCache: z.infer<typeof founderProfileSchema> | null = null;

app.get('/api/founder', (_req, res) => {
  res.json(founderProfileCache || {});
});

app.put('/api/founder', requireAuth, requireRoles([UserRole.SUPER_ADMIN]), (req, res) => {
  const parsed = founderProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid founder profile data.' });
    return;
  }
  founderProfileCache = parsed.data;
  appendAuditLog({
    agencyId: 'platform',
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'FOUNDER_PROFILE_UPDATED',
    entityType: 'site_settings',
    entityId: 'founder',
    metadata: { updatedBy: req.auth!.email },
  });
  res.json(founderProfileCache);
});

// --- SEO: ROBOTS & DYNAMIC SITEMAP ---
function resolveBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const rawProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'estate-core.vercel.app';
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'estate-core.vercel.app';
  return `${proto}://${safeHost}`.replace(/\/+$/, '');
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  res
    .type('text/plain')
    .send(
      `User-agent: *\nAllow: /\nAllow: /founder\nAllow: /verify/\nAllow: /llms.txt\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  const xmlEscape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    { url: `${baseUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { url: `${baseUrl}/founder`, changefreq: 'monthly', priority: '0.8' },
    { url: `${baseUrl}/llms.txt`, changefreq: 'monthly', priority: '0.5' },
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url><loc>${xmlEscape(e.url)}</loc><lastmod>${today}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`).join('\n')}
</urlset>`;
  res.type('application/xml').send(body);
});

app.get('/llms.txt', (_req, res) => {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'llms.txt'),
    path.resolve(process.cwd(), 'dist', 'llms.txt'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      res.type('text/plain; charset=utf-8').send(fs.readFileSync(filePath, 'utf-8'));
      return;
    }
  }
  res
    .type('text/plain; charset=utf-8')
    .send('# EstateOS\n\nPakistan multi-tenant real estate marketplace, Buyer Ownership Vault, Agency Portal, and QR-verified property receipts.\nWebsite: https://estate-core.vercel.app\nFounder: Muhammad Rizwan\n');
});

app.get('/.well-known/security.txt', (_req, res) => {
  const baseUrl = process.env.APP_URL?.trim()?.replace(/\/+$/, '') || 'https://estate-core.vercel.app';
  res
    .type('text/plain; charset=utf-8')
    .send(
      `Contact: mailto:brahu008@gmail.com\nCanonical: ${baseUrl}/.well-known/security.txt\nExpires: 2027-12-31T23:59:59.000Z\nPreferred-Languages: en, ur\nPolicy: ${baseUrl}/founder\n`
    );
});

// Helper: optionally read signed-in user claims without rejecting public visitors
function getOptionalAuth(req: Request) {
  const found = extractToken(req);
  if (!found) return null;
  return verifySessionToken(found.token);
}

// --- AUTH-PROTECTED GEOGRAPHY & 5,000+ PROPERTY LISTINGS ---
app.get('/api/geography', requireAuth, (_req, res) => {
  res.json({ provinces: PAKISTAN_GEOGRAPHY });
});

app.get('/api/public/listings', requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const minBeds = Number(req.query.minBeds || 0);

  const result = queryAllPublicListings(db.properties, {
    page,
    limit,
    province: typeof req.query.province === 'string' ? req.query.province : '',
    city: typeof req.query.city === 'string' ? req.query.city : '',
    colony: typeof req.query.colony === 'string' ? req.query.colony : '',
    category: typeof req.query.category === 'string' ? req.query.category : '',
    mode: typeof req.query.mode === 'string' ? req.query.mode : '',
    q: typeof req.query.q === 'string' ? req.query.q : '',
    agencyId: typeof req.query.agencyId === 'string' ? req.query.agencyId : '',
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : undefined,
    minBeds: Number.isFinite(minBeds) && minBeds > 0 ? minBeds : undefined,
    sort: typeof req.query.sort === 'string' ? req.query.sort : 'newest',
  });

  res.json(result);
});

app.get('/api/public/listings/:id', requireAuth, (req, res) => {
  const flagship = db.properties.find((p) => p.id === req.params.id && p.status !== 'ARCHIVED');
  const property = flagship
    ? { ...enrichFlagshipProperty(flagship), tenantName: undefined }
    : getCatalogPropertyById(req.params.id);

  if (!property) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }

  const agencyRaw = getAgencyByIdPublic(property.agencyId);
  const agency = agencyRaw ? enrichAgencyPublic(agencyRaw) : null;
  const similarRes = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 5,
    city: property.city,
    category: property.category,
  });
  const similar = similarRes.items.filter((s) => s.id !== property.id).slice(0, 4);

  res.json({ property, agency, similar });
});

// --- AUTH-PROTECTED AGENCIES DIRECTORY & PROFILE (10,250+ AGENCIES) ---
app.get('/api/public/agencies', requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(6, Number(req.query.limit || 18)));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const province = typeof req.query.province === 'string' ? req.query.province.trim().toLowerCase() : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const tier = typeof req.query.tier === 'string' ? req.query.tier.trim().toUpperCase() : '';

  const hasFilter = Boolean(q || province || city || (tier && tier !== 'ALL'));
  if (!hasFilter) {
    const startIdx = (page - 1) * limit;
    const items = [];
    for (let i = startIdx; i < Math.min(startIdx + limit, TOTAL_SYNTHETIC_AGENCIES); i++) {
      const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
      items.push(enrichAgencyPublic(ag));
    }
    res.json({
      total: TOTAL_SYNTHETIC_AGENCIES,
      page,
      limit,
      totalPages: Math.ceil(TOTAL_SYNTHETIC_AGENCIES / limit),
      items,
    });
    return;
  }

  const matched = [];
  let totalMatched = 0;
  const startOffset = (page - 1) * limit;
  for (let i = 0; i < TOTAL_SYNTHETIC_AGENCIES; i++) {
    const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
    if (province && ag.province.toLowerCase() !== province) continue;
    if (city && ag.city.toLowerCase() !== city) continue;
    if (tier && tier !== 'ALL' && ag.planTier !== tier) continue;
    if (
      q &&
      !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)
    ) {
      continue;
    }
    if (totalMatched >= startOffset && matched.length < limit) {
      matched.push(enrichAgencyPublic(ag));
    }
    totalMatched++;
  }
  res.json({
    total: totalMatched,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalMatched / limit)),
    items: matched,
  });
});

app.get('/api/public/agencies/:id', requireAuth, (req, res) => {
  const agencyRaw = getAgencyByIdPublic(req.params.id);
  if (!agencyRaw) {
    res.status(404).json({ error: 'Agency not found.' });
    return;
  }
  const agency = enrichAgencyPublic(agencyRaw);
  const byAgency = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 12,
    agencyId: agency.id,
  });
  const listings =
    byAgency.items.length > 0
      ? byAgency.items
      : queryAllPublicListings(db.properties, { page: 1, limit: 8, city: agency.city }).items;

  res.json({ agency, listings });
});

const viewingRequestSchema = z.object({
  propertyId: z.string().min(2).max(80),
  visitorName: z.string().trim().min(2).max(120),
  visitorEmail: z.string().trim().email().max(180),
  visitorPhone: z.string().trim().min(8).max(24),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pinLatitude: z.number().min(23).max(38).nullable().optional(),
  pinLongitude: z.number().min(60).max(78).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

app.post('/api/public/viewings', requireAuth, rateLimit(20, 60_000), (req, res) => {
  const parsed = viewingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid viewing request.', details: parsed.error.issues });
    return;
  }
  const property =
    db.properties.find((p) => p.id === parsed.data.propertyId) ??
    getCatalogPropertyById(parsed.data.propertyId);
  if (!property) {
    res.status(404).json({ error: 'Selected property not found.' });
    return;
  }
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.visitorPhone);
  const record = {
    id: `vw-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: property.agencyId,
    propertyId: property.id,
    propertyTitle: property.title,
    city: property.city,
    visitorName: parsed.data.visitorName,
    visitorEmail: parsed.data.visitorEmail,
    visitorPhoneMasked: phone.valid ? phone.masked : parsed.data.visitorPhone.slice(0, 16),
    preferredDate: parsed.data.preferredDate,
    pinLatitude: parsed.data.pinLatitude ?? property.latitude,
    pinLongitude: parsed.data.pinLongitude ?? property.longitude,
    status: 'REQUESTED' as const,
    notes: parsed.data.notes ?? '',
    userId: optAuth?.sub ?? null,
    createdAt: new Date().toISOString(),
  };
  db.viewings.unshift(record);
  appendAuditLog({
    agencyId: property.agencyId,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.visitorName,
    actorRole: optAuth?.role ?? 'PUBLIC_VISITOR',
    action: 'VIEWING_REQUESTED',
    entityType: 'viewing',
    entityId: record.id,
    metadata: { propertyId: property.id, preferredDate: record.preferredDate },
  });
  res.status(201).json(record);
});

// --- AGENCY INQUIRIES & DIRECT CONTACT ---
const inquirySchema = z.object({
  agencyId: z.string().min(2).max(80),
  propertyId: z.string().max(80).nullable().optional(),
  senderName: z.string().trim().min(2).max(120),
  senderEmail: z.string().trim().email().max(180),
  senderPhone: z.string().trim().min(7).max(24),
  channel: z.enum(['MESSAGE', 'WHATSAPP', 'CALLBACK', 'EMAIL']).default('MESSAGE'),
  message: z.string().trim().min(5).max(1000),
});

app.post('/api/public/inquiries', requireAuth, rateLimit(25, 60_000), (req, res) => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required contact fields.', details: parsed.error.issues });
    return;
  }
  const agency = getAgencyByIdPublic(parsed.data.agencyId);
  if (!agency) {
    res.status(404).json({ error: 'Selected agency not found.' });
    return;
  }
  const property = parsed.data.propertyId
    ? db.properties.find((p) => p.id === parsed.data.propertyId) ?? getCatalogPropertyById(parsed.data.propertyId)
    : null;
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.senderPhone);

  const inquiry = {
    id: `inq-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    agencyPhone: agency.phoneMasked,
    propertyId: property?.id ?? null,
    propertyTitle: property?.title ?? null,
    userId: optAuth?.sub ?? null,
    senderName: parsed.data.senderName,
    senderEmail: parsed.data.senderEmail,
    senderPhoneMasked: phone.valid ? phone.masked : parsed.data.senderPhone.slice(0, 16),
    channel: parsed.data.channel,
    message: parsed.data.message,
    status: 'NEW' as const,
    createdAt: new Date().toISOString(),
  };
  db.inquiries.unshift(inquiry);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.senderName,
    actorRole: optAuth?.role ?? 'PUBLIC_VISITOR',
    action: 'AGENCY_INQUIRY_SENT',
    entityType: 'inquiry',
    entityId: inquiry.id,
    metadata: { channel: inquiry.channel, propertyId: inquiry.propertyId },
  });
  res.status(201).json(inquiry);
});

const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(24),
  topic: z.string().trim().min(2).max(80),
  message: z.string().trim().min(5).max(1200),
});

app.post('/api/public/contact', rateLimit(15, 60_000), (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please fill out all contact fields properly.' });
    return;
  }
  const phone = normalizeAndMaskPkPhone(parsed.data.phone);
  const record = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    phoneMasked: phone.valid ? phone.masked : parsed.data.phone.slice(0, 16),
    topic: parsed.data.topic,
    message: parsed.data.message,
    createdAt: new Date().toISOString(),
  };
  db.contactMessages.unshift(record);
  res.status(201).json({ id: record.id, status: 'received' });
});

// --- MEDIA MANIFEST ENDPOINT (AUTH-PROTECTED) ---
app.get('/api/media/manifest', requireAuth, (req, res) => {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  if (!fs.existsSync(manifestPath)) {
    res.json({
      total_base_assets: 0,
      total_catalog_entries: 0,
      owner_avatar_slot: CORE_MEDIA.ownerAvatar,
      external_urls_used: 0,
      entries: [],
    });
    return;
  }
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));

  const filtered = (raw.entries as Array<Record<string, string>>).filter((e) => {
    if (city && e.city.toLowerCase() !== city) return false;
    if (category && category !== 'ALL' && e.category !== category) return false;
    return true;
  });

  const start = (page - 1) * limit;
  res.json({
    generated_at: raw.generated_at,
    total_base_assets: raw.total_base_assets,
    total_catalog_entries: raw.total_catalog_entries,
    filtered_total: filtered.length,
    page,
    limit,
    external_urls_used: raw.external_urls_used,
    entries: filtered.slice(start, start + limit),
  });
});

// --- AUTHENTICATION ---
app.get('/api/auth/config', (_req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || process.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  res.json({
    googleOAuthEnabled: Boolean(clientId),
    googleClientId: clientId || null,
    demoMode: true,
  });
});

app.get('/api/auth/demo-accounts', (_req, res) => {
  res.json({
    accounts: DEMO_USERS_PUBLIC,
    sandboxPasswordHint: DEMO_SANDBOX_HINT,
  });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(4).max(128),
  rememberMe: z.boolean().optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(5).max(32).optional(),
  countryCode: z.string().trim().max(10).optional(),
  countryIso: z.string().trim().max(4).optional(),
  city: z.string().trim().max(80).optional(),
  province: z.string().trim().max(80).optional(),
  sourcePlatform: z
    .enum(['WEB', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'DIRECT', 'CAMPAIGN', 'REFERRAL'])
    .optional(),
  password: z.string().min(6).max(128),
  rememberMe: z.boolean().optional(),
});

function setSessionCookie(res: Response, token: string, rememberMe: boolean) {
  const maxAgeMs = rememberMe ? 1000 * 60 * 60 * 24 * 30 : 1000 * 60 * 60 * 8;
  res.cookie('estateos_session', token, {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
}

function buildPublicUser(user: (typeof db.users)[number]) {
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId,
    agencyName:
      user.role === UserRole.CUSTOMER
        ? 'Buyer / Customer Account'
        : agency
          ? agency.brandName
          : 'All Agencies (Super Admin)',
    cnicMasked: user.cnicMasked,
    mfaEnabled: user.mfaEnabled,
  };
}

function ensureBuyerProfileForUser(
  user: (typeof db.users)[number],
  meta?: { city?: string; province?: string; sourcePlatform?: SourcePlatform }
): BuyerRecord {
  const existing = db.buyers.find(
    (b) => b.userId === user.id || b.email.toLowerCase() === user.email.toLowerCase()
  );
  if (existing) return existing;
  const nowIso = new Date().toISOString();
  const created: BuyerRecord = {
    id: `buy-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    primaryAgencyId: null,
    primaryAgencyName: 'Direct Portal',
    fullName: user.fullName,
    email: user.email,
    phoneMasked: user.phoneMasked,
    cnicMasked: user.cnicMasked,
    province: meta?.province || 'Sindh',
    city: meta?.city || 'Karachi',
    kycStatus: 'PENDING',
    totalSpentPkr: 0,
    sourcePlatform: meta?.sourcePlatform || 'WEB',
    verifiedById: null,
    verifiedByName: null,
    verifiedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.buyers.unshift(created);
  return created;
}

app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid name, email, and password (min 6 chars).' });
    return;
  }
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }
  const rawPhone = parsed.data.phone?.trim() || '';
  const dialCode = parsed.data.countryCode?.trim() || '';
  const pkCheck = rawPhone && (!dialCode || dialCode === '+92') ? normalizeAndMaskPkPhone(rawPhone) : null;
  const formattedPhone = pkCheck?.valid
    ? pkCheck.masked
    : rawPhone
      ? `${dialCode ? `${dialCode} ` : ''}${rawPhone}`.slice(0, 32)
      : 'Not Provided';
  // Strictly ignore any client-supplied role — self-registration ALWAYS assigns CUSTOMER (buyer)
  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: null,
    fullName: parsed.data.fullName,
    email: normalizedEmail,
    passwordHash: hashPassword(parsed.data.password),
    role: UserRole.CUSTOMER,
    cnicMasked: 'Not Provided',
    phoneMasked: formattedPhone,
    mfaEnabled: false,
    isActive: true,
  };
  db.users.push(newUser);
  db.savedByUser[newUser.id] = [];

  const buyer = ensureBuyerProfileForUser(newUser, {
    city: parsed.data.city,
    province: parsed.data.province,
    sourcePlatform: parsed.data.sourcePlatform,
  });

  const rememberMe = Boolean(parsed.data.rememberMe);
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
  const token = signSessionToken(
    {
      sub: newUser.id,
      email: newUser.email,
      fullName: newUser.fullName,
      role: newUser.role,
      agencyId: null,
    },
    ttlSeconds,
    { userAgent: req.get('user-agent'), ip: req.ip }
  );
  setSessionCookie(res, token, rememberMe);

  appendAuditLog({
    agencyId: 'platform',
    actorUserId: newUser.id,
    actorName: newUser.fullName,
    actorRole: newUser.role,
    action: 'USER_REGISTERED',
    entityType: 'user',
    entityId: newUser.id,
    metadata: { buyerId: buyer.id, sourcePlatform: buyer.sourcePlatform },
  });

  res.status(201).json({
    token,
    user: buildPublicUser(newUser),
  });
});

app.post('/api/auth/login', rateLimit(15, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.isActive);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const rememberMe = Boolean(parsed.data.rememberMe);
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
  const token = signSessionToken(
    {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      agencyId: user.agencyId,
    },
    ttlSeconds,
    { userAgent: req.get('user-agent'), ip: req.ip }
  );
  setSessionCookie(res, token, rememberMe);

  res.json({
    token,
    user: buildPublicUser(user),
  });
});

// Real Google OAuth ID Token verification (strictly requires GOOGLE_CLIENT_ID env var)
app.post('/api/auth/google', rateLimit(15, 60_000), async (req, res) => {
  const schema = z.object({
    credential: z.string().min(20).max(4096),
    rememberMe: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing Google sign-in credential.' });
    return;
  }
  const configuredClientId =
    process.env.GOOGLE_CLIENT_ID?.trim() || process.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  if (!configuredClientId) {
    res.status(503).json({
      error: 'Google OAuth is not configured on this server yet. Set GOOGLE_CLIENT_ID in environment variables.',
    });
    return;
  }

  try {
    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`
    );
    if (!verifyResp.ok) {
      res.status(401).json({ error: 'Google token verification failed.' });
      return;
    }
    const payload = (await verifyResp.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
    };
    if (payload.aud !== configuredClientId) {
      res.status(401).json({ error: 'Google token audience mismatch.' });
      return;
    }
    const verified = payload.email_verified === true || payload.email_verified === 'true';
    if (!payload.email || !verified) {
      res.status(401).json({ error: 'Google account email must be verified.' });
      return;
    }
    const normalizedEmail = payload.email.toLowerCase();
    let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (user && !user.isActive) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }
    if (!user) {
      // New Google sign-ins always receive CUSTOMER (buyer) role — never privileged roles
      user = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        agencyId: null,
        fullName: (payload.name || normalizedEmail.split('@')[0]).slice(0, 120),
        email: normalizedEmail,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: UserRole.CUSTOMER,
        cnicMasked: 'Not Provided',
        phoneMasked: 'Not Provided',
        mfaEnabled: false,
        isActive: true,
      };
      db.users.push(user);
      db.savedByUser[user.id] = [];
      ensureBuyerProfileForUser(user, { sourcePlatform: 'GOOGLE' });
    }

    const rememberMe = Boolean(parsed.data.rememberMe);
    const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
    const token = signSessionToken(
      {
        sub: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        agencyId: user.agencyId,
      },
      ttlSeconds,
      { userAgent: req.get('user-agent'), ip: req.ip }
    );
    setSessionCookie(res, token, rememberMe);

    appendAuditLog({
      agencyId: user.agencyId || 'platform',
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'GOOGLE_OAUTH_SIGN_IN',
      entityType: 'user',
      entityId: user.id,
      metadata: { ipMasked: maskIp(req.ip) },
    });

    res.json({ token, user: buildPublicUser(user) });
  } catch {
    res.status(502).json({ error: 'Could not reach Google OAuth verification service.' });
  }
});

// Bootstrapped Super Admin email (must match firestore.rules exactly)
const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'brahu008@gmail.com';

function resolveFirebaseApiKey(): string {
  const fromEnv = process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      return parsed.apiKey?.trim() || '';
    }
  } catch {
    // ignore read failure
  }
  return '';
}

// Real Firebase Authentication ID Token verification (zero IAM required)
app.post('/api/auth/firebase', rateLimit(20, 60_000), async (req, res) => {
  const schema = z.object({
    idToken: z.string().min(40).max(8192),
    rememberMe: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing Firebase authentication token.' });
    return;
  }

  const firebaseApiKey = resolveFirebaseApiKey();
  if (!firebaseApiKey) {
    res.status(503).json({ error: 'Firebase API key is not configured on the server.' });
    return;
  }

  try {
    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: parsed.data.idToken }),
      }
    );
    if (!verifyResp.ok) {
      res.status(401).json({ error: 'Firebase ID token verification failed.' });
      return;
    }
    const payload = (await verifyResp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const fbUser = payload.users?.[0];
    if (!fbUser?.email || fbUser.emailVerified !== true) {
      res.status(401).json({ error: 'Your Google account email must be verified to continue.' });
      return;
    }

    const normalizedEmail = fbUser.email.toLowerCase();
    const isBootstrappedAdmin = normalizedEmail === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

    let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (user && !user.isActive) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }

    if (!user) {
      user = {
        id: `usr-fb-${fbUser.localId?.slice(0, 12) || crypto.randomUUID().slice(0, 8)}`,
        agencyId: null,
        fullName: (fbUser.displayName || normalizedEmail.split('@')[0]).slice(0, 120),
        email: normalizedEmail,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: isBootstrappedAdmin ? UserRole.SUPER_ADMIN : UserRole.CUSTOMER,
        cnicMasked: 'Not Provided',
        phoneMasked: 'Not Provided',
        mfaEnabled: false,
        isActive: true,
      };
      db.users.push(user);
      db.savedByUser[user.id] = [];
      if (!isBootstrappedAdmin) {
        ensureBuyerProfileForUser(user, { sourcePlatform: 'GOOGLE' });
      }
    } else if (isBootstrappedAdmin && user.role !== UserRole.SUPER_ADMIN) {
      user.role = UserRole.SUPER_ADMIN;
      user.agencyId = null;
    }

    const rememberMe = parsed.data.rememberMe !== false;
    const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
    const token = signSessionToken(
      {
        sub: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        agencyId: user.agencyId,
      },
      ttlSeconds,
      { userAgent: req.get('user-agent'), ip: req.ip }
    );
    setSessionCookie(res, token, rememberMe);

    appendAuditLog({
      agencyId: user.agencyId || 'platform',
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'FIREBASE_GOOGLE_SIGN_IN',
      entityType: 'user',
      entityId: user.id,
      metadata: { ipMasked: maskIp(req.ip), emailVerified: true },
    });

    res.json({ token, user: buildPublicUser(user) });
  } catch {
    res.status(502).json({ error: 'Could not reach Firebase authentication verification service.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const found = extractToken(req);
  if (found) {
    const claims = verifySessionToken(found.token);
    if (claims?.jti) revokeToken(claims.jti);
  }
  res.clearCookie('estateos_session', {
    path: '/',
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
  });
  res.json({ status: 'signed_out' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;
  res.json({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId,
    agencyName:
      user.role === UserRole.CUSTOMER
        ? 'Customer Account'
        : agency
          ? agency.brandName
          : 'All Agencies (Platform Admin)',
    cnicMasked: user.cnicMasked,
    mfaEnabled: user.mfaEnabled,
    rbacMatrix: RBAC_MATRIX,
  });
});

// --- REGULAR USER ACCOUNT (SAVED PROPERTIES, INQUIRIES, VIEWINGS) ---
app.get('/api/account/dashboard', requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const savedIds = db.savedByUser[user.id] ?? [];
  const savedProperties = savedIds
    .map((pid) => {
      const fp = db.properties.find((p) => p.id === pid);
      if (fp) return { ...enrichFlagshipProperty(fp), tenantName: undefined };
      return getCatalogPropertyById(pid);
    })
    .filter(Boolean);

  const inquiries = db.inquiries.filter(
    (inq) => inq.userId === user.id || inq.senderEmail.toLowerCase() === user.email.toLowerCase()
  );
  const viewings = db.viewings.filter(
    (v) => v.userId === user.id || v.visitorEmail.toLowerCase() === user.email.toLowerCase()
  );
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;

  res.json({
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      agencyId: user.agencyId,
      agencyName:
        user.role === UserRole.CUSTOMER
          ? 'Customer Account'
          : agency
            ? agency.brandName
            : 'All Agencies (Platform Admin)',
      cnicMasked: user.cnicMasked,
      mfaEnabled: user.mfaEnabled,
    },
    savedProperties,
    inquiries,
    viewings,
  });
});

app.post('/api/account/saved', requireAuth, (req, res) => {
  const schema = z.object({ propertyId: z.string().min(2).max(80) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid property ID.' });
    return;
  }
  const exists =
    db.properties.some((p) => p.id === parsed.data.propertyId) ||
    Boolean(getCatalogPropertyById(parsed.data.propertyId));
  if (!exists) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  const list = db.savedByUser[req.auth!.sub] ?? [];
  if (!list.includes(parsed.data.propertyId)) {
    list.unshift(parsed.data.propertyId);
    db.savedByUser[req.auth!.sub] = list;
  }
  res.json({ savedIds: list });
});

app.delete('/api/account/saved/:propertyId', requireAuth, (req, res) => {
  const list = db.savedByUser[req.auth!.sub] ?? [];
  db.savedByUser[req.auth!.sub] = list.filter((id) => id !== req.params.propertyId);
  res.json({ savedIds: db.savedByUser[req.auth!.sub] });
});

// Staff view incoming inquiries inside Console
app.get(
  '/api/inquiries',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.inquiries) });
  }
);

app.patch(
  '/api/inquiries/:id',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({ status: z.enum(['NEW', 'REPLIED', 'RESOLVED']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid inquiry status.' });
      return;
    }
    const found = scopeFilter(req, db.inquiries).find((i) => i.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    found.status = parsed.data.status;
    res.json(found);
  }
);

// --- DEDICATED BUYER / CUSTOMER OWNERSHIP VAULT ---
function canAccessBuyer(req: Request, buyer: BuyerRecord): boolean {
  if (!req.auth) return false;
  if (req.auth.role === UserRole.SUPER_ADMIN) return true;
  if (req.auth.role === UserRole.CUSTOMER) {
    return buyer.userId === req.auth.sub || buyer.email.toLowerCase() === req.auth.email.toLowerCase();
  }
  if (
    [UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER].includes(req.auth.role) &&
    req.auth.agencyId
  ) {
    if (buyer.primaryAgencyId === req.auth.agencyId) return true;
    return db.propertyTransactions.some(
      (tx) => tx.buyerId === buyer.id && tx.agencyId === req.auth!.agencyId
    );
  }
  return false;
}

function getScopedTransactions(req: Request): PropertyTransactionRecord[] {
  if (!req.auth) return [];
  if (req.auth.role === UserRole.SUPER_ADMIN) return db.propertyTransactions;
  if (req.auth.role === UserRole.CUSTOMER) {
    return db.propertyTransactions.filter(
      (tx) =>
        tx.buyerEmail.toLowerCase() === req.auth!.email.toLowerCase() ||
        db.buyers.some((b) => b.id === tx.buyerId && b.userId === req.auth!.sub)
    );
  }
  if (
    [UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER].includes(req.auth.role) &&
    req.auth.agencyId
  ) {
    return db.propertyTransactions.filter((tx) => tx.agencyId === req.auth!.agencyId);
  }
  return [];
}

function filterBuyersList(
  buyers: BuyerRecord[],
  txs: PropertyTransactionRecord[],
  query: Record<string, unknown>
) {
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const agencyId = typeof query.agencyId === 'string' ? query.agencyId.trim() : '';
  const city = typeof query.city === 'string' ? query.city.trim().toLowerCase() : '';
  const sourcePlatform =
    typeof query.sourcePlatform === 'string' ? query.sourcePlatform.trim().toUpperCase() : '';
  const propertyId = typeof query.propertyId === 'string' ? query.propertyId.trim() : '';
  const kycStatus = typeof query.kycStatus === 'string' ? query.kycStatus.trim().toUpperCase() : '';

  return buyers.filter((b) => {
    const buyerTxs = txs.filter((tx) => tx.buyerId === b.id);
    if (agencyId && agencyId !== 'ALL') {
      const hasAgency = b.primaryAgencyId === agencyId || buyerTxs.some((tx) => tx.agencyId === agencyId);
      if (!hasAgency) return false;
    }
    if (city && city !== 'ALL' && b.city.toLowerCase() !== city) return false;
    if (sourcePlatform && sourcePlatform !== 'ALL') {
      const matchesSource =
        b.sourcePlatform === sourcePlatform || buyerTxs.some((tx) => tx.sourcePlatform === sourcePlatform);
      if (!matchesSource) return false;
    }
    if (propertyId && !buyerTxs.some((tx) => tx.propertyId === propertyId)) return false;
    if (kycStatus && kycStatus !== 'ALL' && b.kycStatus !== kycStatus) return false;
    if (q) {
      const haystack = [
        b.fullName,
        b.email,
        b.city,
        b.primaryAgencyName,
        ...buyerTxs.map((tx) => `${tx.propertyTitle} ${tx.referenceNo} ${tx.sourcePlatform}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

app.get('/api/buyers', requireAuth, (req, res) => {
  const scopedBuyers = db.buyers.filter((b) => canAccessBuyer(req, b));
  const scopedTxs = getScopedTransactions(req);
  const filtered = filterBuyersList(scopedBuyers, scopedTxs, req.query as Record<string, unknown>);

  const items = filtered.map((b) => {
    const deals = scopedTxs.filter((tx) => tx.buyerId === b.id);
    return {
      ...b,
      dealsCount: deals.length,
      latestDealStatus: deals[0]?.ownershipStatus ?? null,
      latestPropertyTitle: deals[0]?.propertyTitle ?? null,
    };
  });

  const totalVolumePkr = scopedTxs
    .filter((tx) => tx.ownershipStatus !== 'CANCELLED')
    .reduce((sum, tx) => sum + tx.pricePkr, 0);

  res.json({
    items,
    summary: {
      totalBuyers: items.length,
      totalTransactions: scopedTxs.length,
      totalVolumePkr,
      verifiedCount: items.filter((b) => b.kycStatus === 'VERIFIED').length,
    },
  });
});

app.get('/api/buyers/:id', requireAuth, (req, res) => {
  const buyer = db.buyers.find((b) => b.id === req.params.id);
  if (!buyer || !canAccessBuyer(req, buyer)) {
    // Return 404 to prevent buyer ID enumeration across roles/agencies
    res.status(404).json({ error: 'Buyer account not found.' });
    return;
  }
  const transactions = getScopedTransactions(req)
    .filter((tx) => tx.buyerId === buyer.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({ buyer, transactions });
});

const createTransactionSchema = z.object({
  propertyId: z.string().min(2).max(80),
  dealType: z.enum(['PURCHASE', 'RESERVATION']).default('RESERVATION'),
  buyerName: z.string().trim().min(2).max(120).optional(),
  buyerEmail: z.string().trim().email().max(180).optional(),
  buyerPhone: z.string().trim().min(7).max(24).optional(),
  city: z.string().trim().max(80).optional(),
  province: z.string().trim().max(80).optional(),
  sourcePlatform: z
    .enum(['WEB', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'DIRECT', 'CAMPAIGN', 'REFERRAL'])
    .default('WEB'),
  campaignTag: z.string().trim().max(80).optional(),
  originRegion: z.string().trim().max(120).optional(),
  note: z.string().trim().max(400).optional(),
});

app.post('/api/buyers/transactions', requireAuth, rateLimit(20, 60_000), (req, res) => {
  const parsed = createTransactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete the required deal fields.', details: parsed.error.issues });
    return;
  }
  const property =
    db.properties.find((p) => p.id === parsed.data.propertyId) ??
    getCatalogPropertyById(parsed.data.propertyId);
  if (!property) {
    res.status(404).json({ error: 'Selected property not found.' });
    return;
  }

  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(401).json({ error: 'Session user not found.' });
    return;
  }

  const isBuyerSelf = user.role === UserRole.CUSTOMER;
  const targetEmail = isBuyerSelf
    ? user.email.toLowerCase()
    : (parsed.data.buyerEmail || user.email).toLowerCase();
  const targetName = isBuyerSelf ? user.fullName : parsed.data.buyerName || user.fullName;

  let buyer = db.buyers.find((b) => b.email.toLowerCase() === targetEmail);
  const nowIso = new Date().toISOString();
  if (!buyer) {
    const phone = parsed.data.buyerPhone ? normalizeAndMaskPkPhone(parsed.data.buyerPhone) : null;
    buyer = {
      id: `buy-${crypto.randomUUID().slice(0, 8)}`,
      userId: isBuyerSelf ? user.id : null,
      primaryAgencyId: property.agencyId,
      primaryAgencyName: property.agencyName,
      fullName: targetName,
      email: targetEmail,
      phoneMasked: phone?.valid ? phone.masked : user.phoneMasked,
      cnicMasked: user.cnicMasked,
      province: parsed.data.province || property.province,
      city: parsed.data.city || property.city,
      kycStatus: 'PENDING',
      totalSpentPkr: 0,
      sourcePlatform: parsed.data.sourcePlatform as SourcePlatform,
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.buyers.unshift(buyer);
  } else if (!buyer.primaryAgencyId) {
    buyer.primaryAgencyId = property.agencyId;
    buyer.primaryAgencyName = property.agencyName;
  }

  const countryCode = String(
    req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || 'PK'
  )
    .slice(0, 4)
    .toUpperCase();
  const headerCity = typeof req.headers['x-vercel-ip-city'] === 'string'
    ? decodeURIComponent(req.headers['x-vercel-ip-city'])
    : '';
  const originRegion =
    parsed.data.originRegion?.trim() ||
    (headerCity ? `${headerCity}, ${countryCode}` : `${buyer.city}, ${buyer.province}`);

  const agency = db.agencies.find((a) => a.id === property.agencyId);
  const tx: PropertyTransactionRecord = {
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    buyerId: buyer.id,
    buyerName: buyer.fullName,
    buyerEmail: buyer.email,
    propertyId: property.id,
    propertyTitle: property.title,
    agencyId: property.agencyId,
    agencyName: agency?.brandName || property.agencyName,
    agentUserId: null,
    agentName: agency?.brandName || property.agencyName,
    dealType: parsed.data.dealType,
    pricePkr: property.pricePkr,
    currency: 'PKR',
    paymentStatus: 'PENDING',
    ownershipStatus: parsed.data.dealType === 'RESERVATION' ? 'RESERVED' : 'INITIATED',
    referenceNo: `EO-TX-${new Date().getFullYear()}-${String(1000 + db.propertyTransactions.length + 1)}`,
    documents: [],
    sourcePlatform: parsed.data.sourcePlatform as SourcePlatform,
    campaignTag: parsed.data.campaignTag || 'direct-portal',
    originRegion,
    ipMasked: maskIp(req.ip),
    countryCode,
    mapsPlaceId: property.placeId || '',
    lat: property.latitude,
    lng: property.longitude,
    formattedAddress: property.formattedAddress,
    statusHistory: [
      {
        timestamp: nowIso,
        actorName: user.fullName,
        actorRole: user.role,
        action: parsed.data.dealType === 'RESERVATION' ? 'RESERVATION_CREATED' : 'PURCHASE_INITIATED',
        note: parsed.data.note || `Created via ${parsed.data.sourcePlatform} attribution channel.`,
      },
    ],
    verifiedById: null,
    verifiedByName: null,
    verifiedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.propertyTransactions.unshift(tx);
  recomputeBuyerTotal(buyer.id);

  appendAuditLog({
    agencyId: tx.agencyId,
    actorUserId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'BUYER_TRANSACTION_CREATED',
    entityType: 'property_transaction',
    entityId: tx.id,
    metadata: {
      buyerId: buyer.id,
      propertyId: property.id,
      sourcePlatform: tx.sourcePlatform,
      pricePkr: tx.pricePkr,
    },
  });

  res.status(201).json({ buyer, transaction: tx });
});

app.patch(
  '/api/transactions/:id',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER]),
  (req, res) => {
    const schema = z.object({
      paymentStatus: z
        .enum(['PENDING', 'DEPOSIT_PAID', 'PARTIAL', 'PAID', 'REFUNDED', 'CANCELLED'])
        .optional(),
      ownershipStatus: z
        .enum(['INITIATED', 'UNDER_VERIFICATION', 'RESERVED', 'OWNED', 'TRANSFERRED', 'CANCELLED'])
        .optional(),
      sourcePlatform: z
        .enum(['WEB', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'DIRECT', 'CAMPAIGN', 'REFERRAL'])
        .optional(),
      campaignTag: z.string().trim().max(80).optional(),
      verify: z.boolean().optional(),
      note: z.string().trim().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction update.' });
      return;
    }
    const tx = getScopedTransactions(req).find((item) => item.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const changes: string[] = [];
    if (parsed.data.paymentStatus && parsed.data.paymentStatus !== tx.paymentStatus) {
      changes.push(`payment ${tx.paymentStatus} -> ${parsed.data.paymentStatus}`);
      tx.paymentStatus = parsed.data.paymentStatus as PaymentStatus;
    }
    if (parsed.data.ownershipStatus && parsed.data.ownershipStatus !== tx.ownershipStatus) {
      changes.push(`ownership ${tx.ownershipStatus} -> ${parsed.data.ownershipStatus}`);
      tx.ownershipStatus = parsed.data.ownershipStatus as OwnershipStatus;
    }
    if (parsed.data.sourcePlatform && parsed.data.sourcePlatform !== tx.sourcePlatform) {
      if (req.auth!.role !== UserRole.SUPER_ADMIN) {
        res.status(403).json({ error: 'Only Super Admin may override acquisition attribution.' });
        return;
      }
      changes.push(`source ${tx.sourcePlatform} -> ${parsed.data.sourcePlatform}`);
      tx.sourcePlatform = parsed.data.sourcePlatform as SourcePlatform;
    }
    if (parsed.data.campaignTag !== undefined) {
      tx.campaignTag = parsed.data.campaignTag;
    }
    if (parsed.data.verify && req.auth!.role === UserRole.SUPER_ADMIN) {
      tx.verifiedById = req.auth!.sub;
      tx.verifiedByName = req.auth!.fullName;
      tx.verifiedAt = nowIso;
      changes.push('verified by Super Admin');
    }
    tx.updatedAt = nowIso;
    tx.statusHistory.push({
      timestamp: nowIso,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: parsed.data.verify ? 'SUPER_ADMIN_VERIFIED' : 'TRANSACTION_UPDATED',
      note: parsed.data.note || changes.join('; ') || 'Updated record metadata.',
    });
    recomputeBuyerTotal(tx.buyerId);

    appendAuditLog({
      agencyId: tx.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'TRANSACTION_UPDATED',
      entityType: 'property_transaction',
      entityId: tx.id,
      metadata: { changes, note: parsed.data.note || '' },
    });

    res.json(tx);
  }
);

app.post('/api/transactions/:id/documents', requireAuth, (req, res) => {
  const schema = z.object({
    label: z.string().trim().min(2).max(120),
    fileName: z.string().trim().min(2).max(160),
    url: z.string().trim().min(4).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide document label, file name, and URL.' });
    return;
  }
  if (!isSafeExternalOrRelativeUrl(parsed.data.url)) {
    res.status(400).json({ error: 'Document URL must start with https:// or a safe relative path.' });
    return;
  }
  const tx = getScopedTransactions(req).find((item) => item.id === req.params.id);
  if (!tx) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const doc = {
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    label: parsed.data.label,
    fileName: parsed.data.fileName,
    url: parsed.data.url,
    uploadedAt: nowIso,
  };
  tx.documents.push(doc);
  tx.statusHistory.push({
    timestamp: nowIso,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'DOCUMENT_ATTACHED',
    note: `Attached ${doc.label} (${doc.fileName}).`,
  });
  tx.updatedAt = nowIso;

  appendAuditLog({
    agencyId: tx.agencyId,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'TRANSACTION_DOCUMENT_ATTACHED',
    entityType: 'property_transaction',
    entityId: tx.id,
    metadata: { label: doc.label, fileName: doc.fileName },
  });

  res.status(201).json(tx);
});

// --- ISOLATED SUPER ADMIN CONTROL STUDIO (STRICTLY SUPER_ADMIN ONLY) ---
const superAdminOnly = [requireAuth, requireRoles([UserRole.SUPER_ADMIN])];

app.get('/api/admin/overview', ...superAdminOnly, (_req, res) => {
  const activeSessions = listActiveSessions().filter((s) => !s.revokedAt);
  const sourceCounts: Record<string, number> = {};
  for (const tx of db.propertyTransactions) {
    sourceCounts[tx.sourcePlatform] = (sourceCounts[tx.sourcePlatform] || 0) + 1;
  }
  const totalDealVolumePkr = db.propertyTransactions
    .filter((tx) => tx.ownershipStatus !== 'CANCELLED')
    .reduce((sum, tx) => sum + tx.pricePkr, 0);

  res.json({
    counts: {
      properties: db.properties.filter((p) => p.status !== 'ARCHIVED').length,
      agencies: db.agencies.length,
      buyers: db.buyers.length,
      transactions: db.propertyTransactions.length,
      users: db.users.length,
      activeSessions: activeSessions.length,
      auditLogs: db.auditLogs.length,
      totalDealVolumePkr,
    },
    sourceBreakdown: Object.entries(sourceCounts).map(([platform, count]) => ({ platform, count })),
  });
});

const adminPropertySchema = z.object({
  title: z.string().trim().min(3).max(160),
  unitLabel: z.string().trim().min(2).max(100),
  category: z.nativeEnum(PropertyCategory),
  listingMode: z.nativeEnum(ListingMode),
  pricePkr: z.coerce.number().positive(),
  areaLabel: z.string().trim().min(2).max(60),
  bedrooms: z.coerce.number().int().min(0).max(40).default(0),
  bathrooms: z.coerce.number().int().min(0).max(40).default(1),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(120),
  formattedAddress: z.string().trim().min(4).max(240).optional(),
  agencyId: z.string().min(2).max(80),
  placeId: z.string().trim().max(180).optional(),
  latitude: z.coerce.number().min(20).max(40),
  longitude: z.coerce.number().min(58).max(80),
  status: z.enum(['LISTED', 'OCCUPIED', 'MAINTENANCE', 'ARCHIVED']).default('LISTED'),
  description: z.string().trim().max(1500).optional(),
  imageUrl: z.string().trim().max(500).optional(),
});

app.post('/api/admin/properties', ...superAdminOnly, (req, res) => {
  const parsed = adminPropertySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid property fields.', details: parsed.error.issues });
    return;
  }
  const agency = db.agencies.find((a) => a.id === parsed.data.agencyId);
  if (!agency) {
    res.status(404).json({ error: 'Assigned agency not found.' });
    return;
  }
  if (parsed.data.imageUrl && !isSafeExternalOrRelativeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Image URL must use https:// or a safe relative path.' });
    return;
  }
  const imgByCat: Record<PropertyCategory, string> = {
    [PropertyCategory.APARTMENT]: CORE_MEDIA.khiApartment,
    [PropertyCategory.HOUSE]: CORE_MEDIA.lhrVilla,
    [PropertyCategory.COMMERCIAL]: CORE_MEDIA.isbOffice,
    [PropertyCategory.RETAIL]: CORE_MEDIA.rwpRetail,
    [PropertyCategory.WAREHOUSE]: CORE_MEDIA.fsdWarehouse,
    [PropertyCategory.SHOWROOM]: CORE_MEDIA.rwpRetail,
    [PropertyCategory.PLOT]: CORE_MEDIA.lhrVilla,
  };
  const created = {
    id: `prop-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    title: parsed.data.title,
    unitLabel: parsed.data.unitLabel,
    category: parsed.data.category,
    listingMode: parsed.data.listingMode,
    pricePkr: parsed.data.pricePkr,
    monthlyRentPkr: parsed.data.listingMode === ListingMode.SALE ? 0 : parsed.data.pricePkr,
    areaLabel: parsed.data.areaLabel,
    bedrooms: parsed.data.bedrooms,
    bathrooms: parsed.data.bathrooms,
    province: parsed.data.province,
    city: parsed.data.city,
    colony: parsed.data.colony,
    formattedAddress:
      parsed.data.formattedAddress || `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    placeId: parsed.data.placeId || `ChIJ-studio-${crypto.randomUUID().slice(0, 6)}`,
    serviceRadiusKm: 15,
    imageUrl: parsed.data.imageUrl || imgByCat[parsed.data.category],
    fallbackCategory: parsed.data.category,
    landlordName: req.auth!.fullName,
    tenantName: null,
    status: parsed.data.status,
    highlightNote: 'Published via Super Admin Control Studio',
    nearbyAmenities: ['Verified Google Maps pin', 'Assigned agency oversight'],
    description: parsed.data.description,
    isSynthetic: false,
    sourceName: 'SUPER_ADMIN_STUDIO',
    createdAt: new Date().toISOString(),
  };
  db.properties.unshift(created);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'STUDIO_PROPERTY_CREATED',
    entityType: 'property',
    entityId: created.id,
    metadata: { title: created.title, city: created.city, placeId: created.placeId },
  });
  res.status(201).json(created);
});

app.patch('/api/admin/properties/:id', ...superAdminOnly, (req, res) => {
  const prop = db.properties.find((p) => p.id === req.params.id);
  if (!prop) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  const parsed = adminPropertySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid property update.', details: parsed.error.issues });
    return;
  }
  if (parsed.data.imageUrl && !isSafeExternalOrRelativeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Invalid image URL scheme.' });
    return;
  }
  if (parsed.data.agencyId) {
    const ag = db.agencies.find((a) => a.id === parsed.data.agencyId);
    if (!ag) {
      res.status(404).json({ error: 'Assigned agency not found.' });
      return;
    }
    prop.agencyId = ag.id;
    prop.agencyName = ag.brandName;
  }
  const { agencyId: _ignoreAgency, ...rest } = parsed.data;
  Object.assign(prop, rest);
  if (parsed.data.listingMode === ListingMode.SALE) prop.monthlyRentPkr = 0;

  appendAuditLog({
    agencyId: prop.agencyId,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'STUDIO_PROPERTY_UPDATED',
    entityType: 'property',
    entityId: prop.id,
    metadata: { title: prop.title, status: prop.status },
  });
  res.json(prop);
});

app.delete('/api/admin/properties/:id', ...superAdminOnly, (req, res) => {
  const prop = db.properties.find((p) => p.id === req.params.id);
  if (!prop) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  prop.status = 'ARCHIVED';
  appendAuditLog({
    agencyId: prop.agencyId,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'STUDIO_PROPERTY_ARCHIVED',
    entityType: 'property',
    entityId: prop.id,
    metadata: { title: prop.title },
  });
  res.json({ id: prop.id, status: 'ARCHIVED' });
});

app.get('/api/admin/agencies', ...superAdminOnly, (_req, res) => {
  const items = db.agencies.map((ag) => ({
    ...ag,
    dealsCount: db.propertyTransactions.filter((tx) => tx.agencyId === ag.id).length,
    propertiesCount: db.properties.filter((p) => p.agencyId === ag.id && p.status !== 'ARCHIVED').length,
    buyersCount: db.buyers.filter((b) => b.primaryAgencyId === ag.id).length,
  }));
  res.json({ items });
});

const adminAgencySchema = z.object({
  brandName: z.string().trim().min(2).max(120),
  legalName: z.string().trim().min(2).max(160).optional(),
  licenseNo: z.string().trim().min(2).max(60),
  phoneMasked: z.string().trim().min(6).max(30),
  planTier: z.enum(['STARTER', 'PRO', 'ENTERPRISE']).default('PRO'),
  commissionPct: z.coerce.number().min(0).max(25).default(4.5),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(100),
  status: z.enum(['ACTIVE', 'PENDING', 'SUSPENDED']).default('ACTIVE'),
});

app.post('/api/admin/agencies', ...superAdminOnly, (req, res) => {
  const parsed = adminAgencySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agency details.', details: parsed.error.issues });
    return;
  }
  const cityRef = PAKISTAN_GEOGRAPHY.flatMap((p) => p.cities).find(
    (c) => c.name.toLowerCase() === parsed.data.city.toLowerCase()
  );
  const id = `ag-${parsed.data.city.slice(0, 3).toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`;
  const agency = {
    id,
    agencyCode: `EST-${parsed.data.city.slice(0, 3).toUpperCase()}-${String(db.agencies.length + 101)}`,
    brandName: parsed.data.brandName,
    legalName: parsed.data.legalName || `${parsed.data.brandName} Pvt Ltd`,
    licenseNo: parsed.data.licenseNo,
    ntnMasked: `NTN-****-${String(Math.floor(10 + Math.random() * 89))}`,
    phoneMasked: parsed.data.phoneMasked,
    planTier: parsed.data.planTier,
    commissionPct: parsed.data.commissionPct,
    province: parsed.data.province,
    city: parsed.data.city,
    colony: parsed.data.colony,
    formattedAddress: `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
    latitude: cityRef?.lat ?? 31.5204,
    longitude: cityRef?.lng ?? 74.3587,
    serviceRadiusKm: 18,
    status: parsed.data.status,
    isSynthetic: false,
    sourceName: 'SUPER_ADMIN_STUDIO',
  };
  db.agencies.unshift(agency);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'AGENCY_CREATED',
    entityType: 'agency',
    entityId: agency.id,
    metadata: { brandName: agency.brandName, status: agency.status },
  });
  res.status(201).json({ ...agency, dealsCount: 0, propertiesCount: 0, buyersCount: 0 });
});

app.patch('/api/admin/agencies/:id', ...superAdminOnly, (req, res) => {
  const agency = db.agencies.find((a) => a.id === req.params.id);
  if (!agency) {
    res.status(404).json({ error: 'Agency not found.' });
    return;
  }
  const parsed = adminAgencySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agency update.' });
    return;
  }
  Object.assign(agency, parsed.data);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'AGENCY_UPDATED',
    entityType: 'agency',
    entityId: agency.id,
    metadata: { status: agency.status, planTier: agency.planTier },
  });
  res.json({
    ...agency,
    dealsCount: db.propertyTransactions.filter((tx) => tx.agencyId === agency.id).length,
    propertiesCount: db.properties.filter((p) => p.agencyId === agency.id && p.status !== 'ARCHIVED').length,
    buyersCount: db.buyers.filter((b) => b.primaryAgencyId === agency.id).length,
  });
});

app.get('/api/admin/buyers', ...superAdminOnly, (req, res) => {
  const filtered = filterBuyersList(db.buyers, db.propertyTransactions, req.query as Record<string, unknown>);
  const items = filtered.map((b) => ({
    ...b,
    transactions: db.propertyTransactions.filter((tx) => tx.buyerId === b.id),
  }));
  res.json({ items, total: items.length });
});

app.patch('/api/admin/buyers/:id', ...superAdminOnly, (req, res) => {
  const buyer = db.buyers.find((b) => b.id === req.params.id);
  if (!buyer) {
    res.status(404).json({ error: 'Buyer not found.' });
    return;
  }
  const schema = z.object({
    kycStatus: z.enum(['PENDING', 'VERIFIED', 'FLAGGED', 'REJECTED']).optional(),
    sourcePlatform: z
      .enum(['WEB', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'INSTAGRAM', 'GOOGLE', 'DIRECT', 'CAMPAIGN', 'REFERRAL'])
      .optional(),
    primaryAgencyId: z.string().min(2).max(80).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid buyer update.' });
    return;
  }
  const nowIso = new Date().toISOString();
  if (parsed.data.kycStatus) {
    buyer.kycStatus = parsed.data.kycStatus;
    if (parsed.data.kycStatus === 'VERIFIED') {
      buyer.verifiedById = req.auth!.sub;
      buyer.verifiedByName = req.auth!.fullName;
      buyer.verifiedAt = nowIso;
    }
  }
  if (parsed.data.sourcePlatform) {
    buyer.sourcePlatform = parsed.data.sourcePlatform as SourcePlatform;
  }
  if (parsed.data.primaryAgencyId !== undefined) {
    if (parsed.data.primaryAgencyId) {
      const ag = db.agencies.find((a) => a.id === parsed.data.primaryAgencyId);
      if (!ag) {
        res.status(404).json({ error: 'Agency not found.' });
        return;
      }
      buyer.primaryAgencyId = ag.id;
      buyer.primaryAgencyName = ag.brandName;
    } else {
      buyer.primaryAgencyId = null;
      buyer.primaryAgencyName = 'Direct Portal';
    }
  }
  buyer.updatedAt = nowIso;
  appendAuditLog({
    agencyId: buyer.primaryAgencyId || 'platform',
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'BUYER_INTELLIGENCE_UPDATED',
    entityType: 'buyer',
    entityId: buyer.id,
    metadata: parsed.data,
  });
  res.json(buyer);
});

app.get('/api/admin/users', ...superAdminOnly, (_req, res) => {
  const sessions = listActiveSessions().filter((s) => !s.revokedAt);
  const items = db.users.map((u) => {
    const ag = u.agencyId ? db.agencies.find((a) => a.id === u.agencyId) : null;
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      agencyId: u.agencyId,
      agencyName: ag?.brandName || (u.role === UserRole.SUPER_ADMIN ? 'Platform Admin' : 'Direct / Unassigned'),
      isActive: u.isActive,
      mfaEnabled: u.mfaEnabled,
      activeSessionsCount: sessions.filter((s) => s.userId === u.id).length,
    };
  });
  res.json({ items });
});

app.patch('/api/admin/users/:id', ...superAdminOnly, (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const schema = z.object({
    role: z.nativeEnum(UserRole).optional(),
    agencyId: z.string().min(2).max(80).nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }
  // Prevent self-lockout / self-demotion of current Super Admin
  if (user.id === req.auth!.sub) {
    if (parsed.data.isActive === false || (parsed.data.role && parsed.data.role !== UserRole.SUPER_ADMIN)) {
      res.status(409).json({ error: 'You cannot deactivate or demote your own active Super Admin session.' });
      return;
    }
  }
  let revokedCount = 0;
  if (parsed.data.role && parsed.data.role !== user.role) {
    user.role = parsed.data.role;
    revokedCount += revokeAllUserSessions(user.id);
  }
  if (parsed.data.agencyId !== undefined) {
    user.agencyId = parsed.data.agencyId;
  }
  if (parsed.data.isActive !== undefined && parsed.data.isActive !== user.isActive) {
    user.isActive = parsed.data.isActive;
    if (!user.isActive) {
      revokedCount += revokeAllUserSessions(user.id);
    }
  }
  appendAuditLog({
    agencyId: user.agencyId || 'platform',
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'USER_ACCESS_UPDATED',
    entityType: 'user',
    entityId: user.id,
    metadata: { role: user.role, isActive: user.isActive, revokedSessions: revokedCount },
  });
  res.json({
    id: user.id,
    role: user.role,
    agencyId: user.agencyId,
    isActive: user.isActive,
    revokedSessions: revokedCount,
  });
});

app.get('/api/admin/sessions', ...superAdminOnly, (_req, res) => {
  res.json({ items: listActiveSessions() });
});

app.post('/api/admin/sessions/:jti/revoke', ...superAdminOnly, (req, res) => {
  const revoked = revokeSessionByJti(req.params.jti);
  if (!revoked) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  appendAuditLog({
    agencyId: 'platform',
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'SESSION_REVOKED',
    entityType: 'session',
    entityId: req.params.jti,
    metadata: { targetEmail: revoked.email },
  });
  res.json(revoked);
});

app.post('/api/admin/users/:id/revoke-sessions', ...superAdminOnly, (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const count = revokeAllUserSessions(target.id);
  appendAuditLog({
    agencyId: 'platform',
    actorUserId: req.auth!.sub,
    actorName: req.auth!.fullName,
    actorRole: req.auth!.role,
    action: 'USER_SESSIONS_REVOKED',
    entityType: 'user',
    entityId: target.id,
    metadata: { targetEmail: target.email, revokedCount: count },
  });
  res.json({ userId: target.id, revokedCount: count });
});

app.get('/api/admin/audit-logs', ...superAdminOnly, (_req, res) => {
  res.json({ items: db.auditLogs.slice(0, 200) });
});

// --- PROTECTED MULTI-TENANT DASHBOARD ---
function scopeFilter<T extends { agencyId: string }>(req: Request, items: T[]): T[] {
  const agencyId = resolveScopedAgencyId(req);
  if (!agencyId) {
    // Only SUPER_ADMIN reaches null scope
    return req.auth?.role === UserRole.SUPER_ADMIN ? items : [];
  }
  return items.filter((item) => item.agencyId === agencyId);
}

app.get('/api/dashboard/overview', requireAuth, (req, res) => {
  const properties = scopeFilter(req, db.properties);
  const leases = scopeFilter(req, db.leases);
  const ledger = scopeFilter(req, db.ledgerEntries);
  const tickets = scopeFilter(req, db.tickets);
  const viewings = scopeFilter(req, db.viewings);

  const occupiedCount = properties.filter((p) => p.status === 'OCCUPIED').length;
  const occupancyRate = properties.length ? Math.round((occupiedCount / properties.length) * 100) : 0;

  const totalCollectedPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.RENT_PAYMENT)
    .reduce((sum, l) => sum + l.amountPkr, 0);
  const totalInvoicedPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.RENT_INVOICE)
    .reduce((sum, l) => sum + l.amountPkr, 0);
  const depositsHeldPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.DEPOSIT_HELD)
    .reduce((sum, l) => sum + l.amountPkr, 0) -
    ledger
      .filter((l) => l.entryType === LedgerEntryType.DEPOSIT_REFUND)
      .reduce((sum, l) => sum + l.amountPkr, 0);
  const expensesPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.EXPENSE_REPAIR || l.entryType === LedgerEntryType.COMMISSION)
    .reduce((sum, l) => sum + l.amountPkr, 0);

  const monthlyCashflow = [
    { month: 'Jul', collected: Math.round(totalCollectedPkr * 0.72), expenses: Math.round(expensesPkr * 0.65) },
    { month: 'Aug', collected: Math.round(totalCollectedPkr * 0.81), expenses: Math.round(expensesPkr * 0.74) },
    { month: 'Sep', collected: Math.round(totalCollectedPkr * 0.88), expenses: Math.round(expensesPkr * 0.52) },
    { month: 'Oct', collected: Math.round(totalCollectedPkr * 0.94), expenses: Math.round(expensesPkr * 0.89) },
    { month: 'Nov', collected: Math.round(totalCollectedPkr * 0.98), expenses: Math.round(expensesPkr * 0.71) },
    { month: 'Dec', collected: totalCollectedPkr, expenses: expensesPkr },
  ];

  const scopedAgencyId = resolveScopedAgencyId(req);
  const activeAgency = scopedAgencyId
    ? db.agencies.find((a) => a.id === scopedAgencyId) ?? null
    : null;

  res.json({
    scopeLabel: activeAgency ? activeAgency.brandName : 'All Pakistan Agencies (Super Admin)',
    metrics: {
      propertiesCount: properties.length,
      activeLeases: leases.filter((l) => l.status === LeaseStatus.ACTIVE || l.status === LeaseStatus.EXPIRING).length,
      occupancyRate,
      totalCollectedPkr,
      totalInvoicedPkr,
      depositsHeldPkr,
      openTickets: tickets.filter((t) => t.status === TicketStatus.OPEN || t.status === TicketStatus.IN_PROGRESS).length,
      pendingViewings: viewings.filter((v) => v.status === 'REQUESTED' || v.status === 'CONFIRMED').length,
      syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES,
    },
    monthlyCashflow,
    rbacMatrix: RBAC_MATRIX,
  });
});

// --- PROPERTIES (STRICT TENANT ISOLATION: 404 ON CROSS-AGENCY ID) ---
app.get('/api/properties', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.properties) });
});

app.get('/api/properties/:id', requireAuth, (req, res) => {
  const scoped = scopeFilter(req, db.properties);
  const found = scoped.find((p) => p.id === req.params.id);
  if (!found) {
    // Intentionally return 404 (not 403) to prevent cross-agency ID enumeration
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  res.json(found);
});

const createPropertySchema = z.object({
  title: z.string().trim().min(3).max(160),
  unitLabel: z.string().trim().min(2).max(100),
  category: z.nativeEnum(PropertyCategory),
  listingMode: z.nativeEnum(ListingMode),
  pricePkr: z.coerce.number().positive(),
  areaLabel: z.string().trim().min(2).max(60),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(120),
  latitude: z.coerce.number().min(23).max(38).optional(),
  longitude: z.coerce.number().min(60).max(78).optional(),
});

app.post(
  '/api/properties',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const parsed = createPropertySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid property fields.', details: parsed.error.issues });
      return;
    }
    const agencyId = req.auth!.agencyId ?? 'ag-khi-001';
    const agency = db.agencies.find((a) => a.id === agencyId) ?? db.agencies[0];
    const cityRef = PAKISTAN_GEOGRAPHY.flatMap((p) => p.cities).find(
      (c) => c.name.toLowerCase() === parsed.data.city.toLowerCase()
    );
    const imgByCat: Record<PropertyCategory, string> = {
      [PropertyCategory.APARTMENT]: CORE_MEDIA.khiApartment,
      [PropertyCategory.HOUSE]: CORE_MEDIA.lhrVilla,
      [PropertyCategory.COMMERCIAL]: CORE_MEDIA.isbOffice,
      [PropertyCategory.RETAIL]: CORE_MEDIA.rwpRetail,
      [PropertyCategory.WAREHOUSE]: CORE_MEDIA.fsdWarehouse,
      [PropertyCategory.SHOWROOM]: CORE_MEDIA.rwpRetail,
      [PropertyCategory.PLOT]: CORE_MEDIA.lhrVilla,
    };

    const created = {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: agency.id,
      agencyName: agency.brandName,
      title: parsed.data.title,
      unitLabel: parsed.data.unitLabel,
      category: parsed.data.category,
      listingMode: parsed.data.listingMode,
      pricePkr: parsed.data.pricePkr,
      monthlyRentPkr: parsed.data.listingMode === ListingMode.SALE ? 0 : parsed.data.pricePkr,
      areaLabel: parsed.data.areaLabel,
      bedrooms: parsed.data.category === PropertyCategory.APARTMENT || parsed.data.category === PropertyCategory.HOUSE ? 3 : 0,
      bathrooms: parsed.data.category === PropertyCategory.PLOT ? 0 : 2,
      province: parsed.data.province,
      city: parsed.data.city,
      colony: parsed.data.colony,
      formattedAddress: `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
      latitude: parsed.data.latitude ?? cityRef?.lat ?? 31.5204,
      longitude: parsed.data.longitude ?? cityRef?.lng ?? 74.3587,
      placeId: `ChIJ-local-${crypto.randomUUID().slice(0, 6)}`,
      serviceRadiusKm: 15,
      imageUrl: imgByCat[parsed.data.category],
      fallbackCategory: parsed.data.category,
      landlordName: req.auth!.fullName,
      tenantName: null,
      status: 'LISTED' as const,
      highlightNote: 'Newly added listing · Verified agency scope',
      nearbyAmenities: ['Primary arterial access', 'Local civic market'],
      isSynthetic: false,
      sourceName: 'OPERATOR_ENTRY',
      createdAt: new Date().toISOString(),
    };
    db.properties.unshift(created);
    appendAuditLog({
      agencyId: agency.id,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'PROPERTY_CREATED',
      entityType: 'property',
      entityId: created.id,
      metadata: { title: created.title, city: created.city },
    });
    res.status(201).json(created);
  }
);

// --- LEASES & STATE MACHINE ---
app.get('/api/leases', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.leases) });
});

app.post(
  '/api/leases/:id/transition',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({
      nextStatus: z.nativeEnum(LeaseStatus),
      reason: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lease transition request.' });
      return;
    }

    const lease = scopeFilter(req, db.leases).find((l) => l.id === req.params.id);
    if (!lease) {
      res.status(404).json({ error: 'Lease not found.' });
      return;
    }
    const allowed = VALID_LEASE_TRANSITIONS[lease.status];
    if (!allowed.includes(parsed.data.nextStatus)) {
      res.status(409).json({
        error: `Cannot transition lease from ${lease.status} to ${parsed.data.nextStatus}. Allowed: ${allowed.join(', ') || 'none'}.`,
      });
      return;
    }

    const previousStatus = lease.status;
    lease.status = parsed.data.nextStatus;
    lease.updatedAt = new Date().toISOString();

    appendAuditLog({
      agencyId: lease.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'LEASE_STATUS_TRANSITIONED',
      entityType: 'lease',
      entityId: lease.id,
      metadata: { from: previousStatus, to: lease.status, reason: parsed.data.reason ?? '' },
    });

    res.json(lease);
  }
);

// --- APPEND-ONLY FINANCIAL LEDGER ---
app.get('/api/ledger', requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const netBalancePkr = entries.reduce((acc, e) => {
    if (e.direction === 'CREDIT') return acc + e.amountPkr;
    if (e.direction === 'DEBIT') return acc - e.amountPkr;
    return acc;
  }, 0);
  const outstandingInvoicedPkr =
    entries.filter((e) => e.entryType === LedgerEntryType.RENT_INVOICE).reduce((s, e) => s + e.amountPkr, 0) -
    entries.filter((e) => e.entryType === LedgerEntryType.RENT_PAYMENT).reduce((s, e) => s + e.amountPkr, 0);

  res.json({
    items: entries,
    summary: {
      netBalancePkr,
      outstandingInvoicedPkr: Math.max(0, outstandingInvoicedPkr),
      totalEntries: entries.length,
    },
  });
});

const ledgerEntrySchema = z.object({
  leaseId: z.string().nullable().optional(),
  entryType: z.nativeEnum(LedgerEntryType),
  amountPkr: z.coerce.number().positive().max(100000000),
  referenceNo: z.string().trim().min(2).max(40),
  note: z.string().trim().min(2).max(280),
});

app.post(
  '/api/ledger',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const parsed = ledgerEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ledger entry.', details: parsed.error.issues });
      return;
    }

    const scopedAgencyId = req.auth!.agencyId ?? 'ag-khi-001';
    let propertyTitle = 'Portfolio Escrow Ledger';
    if (parsed.data.leaseId) {
      const lease = scopeFilter(req, db.leases).find((l) => l.id === parsed.data.leaseId);
      if (!lease) {
        res.status(404).json({ error: 'Referenced lease not found in your agency scope.' });
        return;
      }
      propertyTitle = lease.propertyTitle;
    }

    const direction: 'CREDIT' | 'DEBIT' | 'CHARGE' =
      parsed.data.entryType === LedgerEntryType.RENT_INVOICE
        ? 'CHARGE'
        : [LedgerEntryType.RENT_PAYMENT, LedgerEntryType.DEPOSIT_HELD].includes(parsed.data.entryType)
          ? 'CREDIT'
          : 'DEBIT';

    const entry = {
      id: `led-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: scopedAgencyId,
      leaseId: parsed.data.leaseId ?? null,
      propertyTitle,
      entryType: parsed.data.entryType,
      amountPkr: parsed.data.amountPkr,
      direction,
      referenceNo: parsed.data.referenceNo,
      note: parsed.data.note,
      recordedBy: req.auth!.fullName,
      isSynthetic: false,
      createdAt: new Date().toISOString(),
    };
    db.ledgerEntries.unshift(entry);
    appendAuditLog({
      agencyId: scopedAgencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'LEDGER_ENTRY_APPENDED',
      entityType: 'ledger_entry',
      entityId: entry.id,
      metadata: { entryType: entry.entryType, amountPkr: entry.amountPkr, ref: entry.referenceNo },
    });
    res.status(201).json(entry);
  }
);

app.get('/api/export/ledger.csv', requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries);
  const headers = ['id', 'createdAt', 'propertyTitle', 'entryType', 'direction', 'amountPkr', 'referenceNo', 'recordedBy', 'note'];
  const lines = [
    headers.join(','),
    ...entries.map((e) => headers.map((h) => safeCsvCell((e as unknown as Record<string, unknown>)[h])).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="estateos-ledger.csv"');
  res.send(lines.join('\n'));
});

// --- MAINTENANCE TICKETS & NEAREST-TECH ROUTING ---
app.get('/api/maintenance', requireAuth, (req, res) => {
  const tickets = scopeFilter(req, db.tickets).map((t) => {
    const nearest = findNearestTechnician(t.agencyId, t.latitude, t.longitude);
    return {
      ...t,
      suggestedTech: nearest
        ? { id: nearest.user.id, name: nearest.user.fullName, distanceKm: nearest.distanceKm }
        : null,
    };
  });
  res.json({ items: tickets });
});

app.post(
  '/api/maintenance',
  requireAuth,
  (req, res) => {
    const schema = z.object({
      propertyId: z.string().min(2),
      title: z.string().trim().min(3).max(180),
      category: z.string().trim().min(2).max(40),
      priority: z.nativeEnum(TicketPriority),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket payload.' });
      return;
    }
    const property = scopeFilter(req, db.properties).find((p) => p.id === parsed.data.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found in your agency scope.' });
      return;
    }
    const nearest = findNearestTechnician(property.agencyId, property.latitude, property.longitude);
    const ticket = {
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: property.agencyId,
      propertyId: property.id,
      propertyTitle: property.title,
      city: property.city,
      colony: property.colony,
      title: parsed.data.title,
      category: parsed.data.category,
      priority: parsed.data.priority,
      status: TicketStatus.OPEN,
      assignedToId: nearest ? nearest.user.id : null,
      assignedToName: nearest ? nearest.user.fullName : null,
      latitude: property.latitude,
      longitude: property.longitude,
      estimatedDistanceKm: nearest ? nearest.distanceKm : null,
      isSynthetic: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.tickets.unshift(ticket);
    appendAuditLog({
      agencyId: property.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'MAINTENANCE_TICKET_CREATED',
      entityType: 'ticket',
      entityId: ticket.id,
      metadata: { priority: ticket.priority, assignedTo: ticket.assignedToName },
    });
    res.status(201).json(ticket);
  }
);

app.patch(
  '/api/maintenance/:id',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER, UserRole.MAINTENANCE_STAFF]),
  (req, res) => {
    const schema = z.object({
      status: z.nativeEnum(TicketStatus).optional(),
      assignNearest: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket update.' });
      return;
    }
    const ticket = scopeFilter(req, db.tickets).find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    if (parsed.data.assignNearest) {
      const nearest = findNearestTechnician(ticket.agencyId, ticket.latitude, ticket.longitude);
      if (nearest) {
        ticket.assignedToId = nearest.user.id;
        ticket.assignedToName = nearest.user.fullName;
        ticket.estimatedDistanceKm = haversineDistanceKm(
          nearest.user.baseLat!,
          nearest.user.baseLng!,
          ticket.latitude,
          ticket.longitude
        );
      }
    }
    if (parsed.data.status) {
      ticket.status = parsed.data.status;
    }
    ticket.updatedAt = new Date().toISOString();
    appendAuditLog({
      agencyId: ticket.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'MAINTENANCE_TICKET_UPDATED',
      entityType: 'ticket',
      entityId: ticket.id,
      metadata: { status: ticket.status, assignedTo: ticket.assignedToName },
    });
    res.json(ticket);
  }
);

// --- VIEWINGS & AUDIT LOGS ---
app.get('/api/viewings', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.viewings) });
});

app.get(
  '/api/audit-logs',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.auditLogs).slice(0, 100) });
  }
);

// --- 10,000+ SYNTHETIC AGENCY DIRECTORY ---
app.get('/api/agencies/directory', requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(5, Number(req.query.limit || 20)));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const province = typeof req.query.province === 'string' ? req.query.province.trim().toLowerCase() : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const tier = typeof req.query.tier === 'string' ? req.query.tier.trim().toUpperCase() : '';

  // Fast deterministic pagination over 10,250 synthetic records
  const hasFilter = Boolean(q || province || city || (tier && tier !== 'ALL'));
  if (!hasFilter) {
    const startIdx = (page - 1) * limit;
    const items = [];
    for (let i = startIdx; i < Math.min(startIdx + limit, TOTAL_SYNTHETIC_AGENCIES); i++) {
      items.push(i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i));
    }
    res.json({ total: TOTAL_SYNTHETIC_AGENCIES, page, limit, items });
    return;
  }

  const matched = [];
  const scanLimit = TOTAL_SYNTHETIC_AGENCIES;
  let totalMatched = 0;
  const startOffset = (page - 1) * limit;
  for (let i = 0; i < scanLimit; i++) {
    const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
    if (province && ag.province.toLowerCase() !== province) continue;
    if (city && ag.city.toLowerCase() !== city) continue;
    if (tier && tier !== 'ALL' && ag.planTier !== tier) continue;
    if (
      q &&
      !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)
    ) {
      continue;
    }
    if (totalMatched >= startOffset && matched.length < limit) {
      matched.push(ag);
    }
    totalMatched++;
  }

  res.json({ total: totalMatched, page, limit, items: matched });
});

// --- CSV / JSON BULK IMPORTER PREVIEW ---
app.post(
  '/api/import/preview',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({
      rawInput: z.string().min(5).max(500000),
      format: z.enum(['csv', 'json']),
      sourceName: z.string().trim().max(80).default('VERIFIED_UPLOAD'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid import payload.' });
      return;
    }
    const result = processBulkImport(parsed.data.rawInput, parsed.data.format, parsed.data.sourceName);
    res.json(result);
  }
);

// --- AGENTIC AI COPILOT (HUMAN-IN-THE-LOOP) ---
app.get('/api/copilot/proposals', requireAuth, (req, res) => {
  res.json({
    items: scopeFilter(req, db.proposals),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/copilot/analyze', requireAuth, rateLimit(15, 60_000), async (req, res) => {
  const schema = z.object({
    prompt: z.string().trim().min(4).max(1000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a concise operations prompt.' });
    return;
  }

  const agencyId = req.auth!.agencyId ?? 'ag-khi-001';
  const scopedProps = scopeFilter(req, db.properties);
  const scopedLeases = scopeFilter(req, db.leases);
  const scopedLedger = scopeFilter(req, db.ledgerEntries);
  const scopedTickets = scopeFilter(req, db.tickets);

  const contextSummary = [
    `Properties (${scopedProps.length}): ${scopedProps.map((p) => `${p.title} [${p.city}, PKR ${p.pricePkr}, ${p.status}]`).join('; ')}`,
    `Leases (${scopedLeases.length}): ${scopedLeases.map((l) => `${l.unitCode} (${l.status}, PKR ${l.monthlyRentPkr}/mo, tenant ${l.tenantName})`).join('; ')}`,
    `Ledger entries (${scopedLedger.length}): ${scopedLedger.slice(0, 6).map((e) => `${e.referenceNo} ${e.entryType} PKR ${e.amountPkr}`).join('; ')}`,
    `Open tickets (${scopedTickets.filter((t) => t.status !== 'CLOSED').length}): ${scopedTickets.map((t) => `${t.title} [${t.priority}, ${t.status}]`).join('; ')}`,
  ].join('\n');

  try {
    const result = await runEstateCopilot({ prompt: parsed.data.prompt, contextSummary });
    const proposal = {
      id: `prop-ai-${crypto.randomUUID().slice(0, 8)}`,
      agencyId,
      kind: result.kind,
      title: result.title,
      summary: result.summary,
      draftContent: result.draftContent,
      targetEntityId: scopedLeases[0]?.id ?? null,
      amountPkr: result.amountPkr,
      requiresApproval: result.requiresApproval,
      status: result.requiresApproval ? ('PROPOSED' as const) : ('INFORMATIONAL' as const),
      createdAt: new Date().toISOString(),
    };
    db.proposals.unshift(proposal);
    appendAuditLog({
      agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'COPILOT_PROPOSAL_GENERATED',
      entityType: 'copilot_proposal',
      entityId: proposal.id,
      metadata: { kind: proposal.kind, requiresApproval: proposal.requiresApproval },
    });
    res.status(201).json(proposal);
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode || 502;
    res.status(statusCode).json({
      error: err instanceof Error ? err.message : 'Unable to reach AI Copilot service.',
    });
  }
});

app.post(
  '/api/copilot/proposals/:id/decision',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER]),
  (req, res) => {
    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      confirmationNote: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision payload.' });
      return;
    }
    const proposal = scopeFilter(req, db.proposals).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Copilot proposal not found.' });
      return;
    }
    if (proposal.status === 'APPROVED' || proposal.status === 'REJECTED') {
      res.status(409).json({ error: `Proposal has already been ${proposal.status.toLowerCase()}.` });
      return;
    }

    proposal.status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    // If approved payout or rent waiver, append corresponding immutable ledger entry
    if (parsed.data.decision === 'APPROVE' && proposal.amountPkr && proposal.kind === 'PAYOUT_RELEASE') {
      db.ledgerEntries.unshift({
        id: `led-${crypto.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: LedgerEntryType.PAYOUT,
        amountPkr: proposal.amountPkr,
        direction: 'DEBIT',
        referenceNo: `PAYOUT-${Date.now().toString().slice(-6)}`,
        note: `Approved via Copilot Human-in-the-Loop: ${parsed.data.confirmationNote || 'Owner confirmed'}`,
        recordedBy: req.auth!.fullName,
        isSynthetic: false,
        createdAt: new Date().toISOString(),
      });
    } else if (parsed.data.decision === 'APPROVE' && proposal.amountPkr && proposal.kind === 'RENT_WAIVER') {
      db.ledgerEntries.unshift({
        id: `led-${crypto.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: LedgerEntryType.ADJUSTMENT,
        amountPkr: proposal.amountPkr,
        direction: 'CREDIT',
        referenceNo: `WAIV-${Date.now().toString().slice(-6)}`,
        note: `Approved rent waiver adjustment: ${parsed.data.confirmationNote || 'Owner confirmed'}`,
        recordedBy: req.auth!.fullName,
        isSynthetic: false,
        createdAt: new Date().toISOString(),
      });
    }

    appendAuditLog({
      agencyId: proposal.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: parsed.data.decision === 'APPROVE' ? 'COPILOT_ACTION_APPROVED' : 'COPILOT_ACTION_REJECTED',
      entityType: 'copilot_proposal',
      entityId: proposal.id,
      metadata: {
        kind: proposal.kind,
        amountPkr: proposal.amountPkr,
        note: parsed.data.confirmationNote ?? '',
      },
    });

    res.json(proposal);
  }
);

// --- VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS ---
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global error handler — never leak internal stack traces to clients
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled request error:', err.message);
    if (res.headersSent) return;
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EstateOS server listening on http://localhost:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

export { app };
export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start EstateOS server:', err);
    process.exit(1);
  });
}
