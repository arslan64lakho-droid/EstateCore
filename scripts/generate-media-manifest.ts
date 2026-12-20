import fs from 'node:fs';
import path from 'node:path';

interface BaseAssetDef {
  id: string;
  category: string;
  variantTag: string;
  aspectRatio: '16:9' | '4:3' | '1:1';
  localPath: string;
  fallbackPath: string;
}

const CORE_IMAGES = {
  khiApartment: '/src/assets/images/khi_apartment_luxury_1797759705210.jpg',
  lhrVilla: '/src/assets/images/lhr_villa_modern_1797759705345.jpg',
  isbOffice: '/src/assets/images/isb_corporate_tower_1797759705681.jpg',
  rwpRetail: '/src/assets/images/rwp_retail_arcade_1797759705849.jpg',
  fsdWarehouse: '/src/assets/images/fsd_industrial_warehouse_1797759705524.jpg',
  ownerAvatar: '/src/assets/images/owner_muhammad_rizwan_1797759704233.jpg',
};

const BASE_TEMPLATES: BaseAssetDef[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `BASE-APT-${String(i + 1).padStart(2, '0')}`,
    category: 'APARTMENT',
    variantTag: ['hero-living', 'sea-balcony', 'dining-view', 'kitchen-suite', 'master-bed', 'dusk-lounge', 'corner-glass', 'loft-study', 'terrace-deck', 'foyer-marble', 'guest-suite', 'tower-facade'][i],
    aspectRatio: (i === 0 ? '16:9' : '4:3') as '16:9' | '4:3',
    localPath: CORE_IMAGES.khiApartment,
    fallbackPath: '/assets/fallbacks/apartment.svg',
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `BASE-HSE-${String(i + 1).padStart(2, '0')}`,
    category: 'HOUSE',
    variantTag: ['twilight-facade', 'lawn-courtyard', 'driveway-entry', 'corner-plot-view', 'double-height', 'terrace-lounge', 'pool-deck', 'garden-wall', 'portico-night', 'side-elevation', 'roof-deck', 'annex-suite'][i],
    aspectRatio: '4:3' as const,
    localPath: CORE_IMAGES.lhrVilla,
    fallbackPath: '/assets/fallbacks/house.svg',
  })),
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `BASE-COM-${String(i + 1).padStart(2, '0')}`,
    category: 'COMMERCIAL',
    variantTag: ['glass-lobby', 'exec-floor', 'boardroom', 'margalla-view', 'reception', 'co-work-wing', 'elevator-core', 'sky-lounge', 'facade-day', 'it-suite'][i],
    aspectRatio: '4:3' as const,
    localPath: CORE_IMAGES.isbOffice,
    fallbackPath: '/assets/fallbacks/commercial.svg',
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    id: `BASE-RET-${String(i + 1).padStart(2, '0')}`,
    category: 'RETAIL',
    variantTag: ['arcade-front', 'corner-showroom', 'promenade', 'glass-display', 'mezzanine', 'colonnade', 'evening-lit', 'plaza-court'][i],
    aspectRatio: '4:3' as const,
    localPath: CORE_IMAGES.rwpRetail,
    fallbackPath: '/assets/fallbacks/retail.svg',
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    id: `BASE-WRH-${String(i + 1).padStart(2, '0')}`,
    category: 'WAREHOUSE',
    variantTag: ['loading-bays', 'container-yard', 'steel-span', 'apron-gate', 'cold-zone', 'dock-ramp', 'office-block', 'perimeter'][i],
    aspectRatio: '4:3' as const,
    localPath: CORE_IMAGES.fsdWarehouse,
    fallbackPath: '/assets/fallbacks/warehouse.svg',
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `BASE-PLT-${String(i + 1).padStart(2, '0')}`,
    category: 'PLOT',
    variantTag: ['sector-masterplan', 'boulevard-corner', 'park-facing', 'green-belt', 'avenue-grid'][i],
    aspectRatio: '16:9' as const,
    localPath: CORE_IMAGES.lhrVilla,
    fallbackPath: '/assets/fallbacks/plot.svg',
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    id: `BASE-OPS-${String(i + 1).padStart(2, '0')}`,
    category: 'AGENCY_HQ',
    variantTag: ['consultation-desk', 'city-map-wall', 'ops-war-room', 'hvac-inspection'][i],
    aspectRatio: '4:3' as const,
    localPath: CORE_IMAGES.isbOffice,
    fallbackPath: '/assets/fallbacks/commercial.svg',
  })),
  {
    id: 'BASE-OWN-01',
    category: 'OWNER_AVATAR',
    variantTag: 'muhammad-rizwan-portrait',
    aspectRatio: '1:1',
    localPath: CORE_IMAGES.ownerAvatar,
    fallbackPath: '/assets/owner-muhammad-rizwan.jpg',
  },
];

const CITIES = [
  { province: 'Sindh', city: 'Karachi', colonies: ['Clifton Block 4', 'DHA Phase 8', 'PECHS', 'Gulistan-e-Jauhar'] },
  { province: 'Sindh', city: 'Hyderabad', colonies: ['Qasimabad Ph 2', 'Latifabad', 'Cantt'] },
  { province: 'Punjab', city: 'Lahore', colonies: ['DHA Phase 5', 'Gulberg III', 'Model Town', 'Johar Town'] },
  { province: 'Islamabad Capital Territory', city: 'Islamabad', colonies: ['Blue Area', 'F-7 Markaz', 'E-11/2', 'G-13'] },
  { province: 'Punjab', city: 'Rawalpindi', colonies: ['Chaklala Scheme III', 'Bahria Town Ph 7', 'Satellite Town'] },
  { province: 'Punjab', city: 'Faisalabad', colonies: ['East Canal Road', 'Kohinoor City', 'Peoples Colony'] },
  { province: 'Punjab', city: 'Multan', colonies: ['Bosan Road', 'DHA Multan', 'Gulgasht'] },
  { province: 'Punjab', city: 'Sialkot', colonies: ['Cantt', 'Model Town', 'Kashmir Road'] },
  { province: 'Khyber Pakhtunkhwa', city: 'Peshawar', colonies: ['Hayatabad Ph 3', 'University Town', 'Cantt'] },
  { province: 'Balochistan', city: 'Quetta', colonies: ['Jinnah Town', 'Cantt', 'Satellite Town'] },
  { province: 'Gilgit-Baltistan', city: 'Gilgit', colonies: ['Jutial', 'Konodas'] },
  { province: 'Azad Jammu & Kashmir', city: 'Muzaffarabad', colonies: ['Upper Adda', 'Lower Plate'] },
];

const MODES = ['RENT', 'SALE', 'BOTH'] as const;

export interface ManifestEntry {
  asset_id: string;
  province: string;
  city: string;
  colony: string;
  category: string;
  listing_mode: string;
  variant_tag: string;
  aspect_ratio: string;
  base_asset: string;
  local_path: string;
  fallback_path: string;
  is_synthetic: true;
}

export function buildMediaManifest(totalEntries = 1120): ManifestEntry[] {
  const entries: ManifestEntry[] = [];
  for (let i = 0; i < totalEntries; i++) {
    const cityDef = CITIES[i % CITIES.length];
    const colony = cityDef.colonies[i % cityDef.colonies.length];
    const base = BASE_TEMPLATES[i % BASE_TEMPLATES.length];
    const mode = MODES[i % MODES.length];

    entries.push({
      asset_id: `EOS-MED-${String(i + 1).padStart(4, '0')}`,
      province: cityDef.province,
      city: cityDef.city,
      colony,
      category: base.category,
      listing_mode: mode,
      variant_tag: base.variantTag,
      aspect_ratio: base.aspectRatio,
      base_asset: base.id,
      local_path: base.localPath,
      fallback_path: base.fallbackPath,
      is_synthetic: true,
    });
  }
  return entries;
}

function csvEscape(v: string | boolean): string {
  const s = String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function run() {
  const outDir = path.resolve(process.cwd(), 'public/assets');
  fs.mkdirSync(outDir, { recursive: true });

  const entries = buildMediaManifest(1120);
  const manifestPayload = {
    generated_at: new Date().toISOString(),
    total_base_assets: BASE_TEMPLATES.length,
    total_catalog_entries: entries.length,
    owner_avatar_slot: '/assets/owner-muhammad-rizwan.jpg',
    external_urls_used: 0,
    entries,
  };

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifestPayload, null, 2), 'utf8');

  const headers = [
    'asset_id',
    'province',
    'city',
    'colony',
    'category',
    'listing_mode',
    'variant_tag',
    'aspect_ratio',
    'base_asset',
    'local_path',
    'fallback_path',
    'is_synthetic',
  ] as const;

  const csvRows = [
    headers.join(','),
    ...entries.map((entry) => headers.map((h) => csvEscape(entry[h])).join(',')),
  ];
  fs.writeFileSync(path.join(outDir, 'manifest.csv'), csvRows.join('\n'), 'utf8');

  console.log(
    `Generated EstateOS media manifest: ${BASE_TEMPLATES.length} base assets -> ${entries.length} catalog entries in public/assets/manifest.{json,csv}`
  );
}

run();
