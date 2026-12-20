import {
  AgencyRecord,
  ListingMode,
  PropertyCategory,
  PropertyRecord,
} from '../types';
import {
  CORE_MEDIA,
  FLAGSHIP_AGENCIES,
  generateSyntheticAgencyAt,
  PAKISTAN_GEOGRAPHY,
  TOTAL_SYNTHETIC_AGENCIES,
} from './store';

export const TOTAL_CATALOG_PROPERTIES = 5000;

export const LOCAL_GALLERY: Record<PropertyCategory, string[]> = {
  [PropertyCategory.APARTMENT]: [
    '/src/assets/images/khi_apartment_luxury_1797759705210.jpg',
    '/src/assets/images/pk_apartment_tower_1797761724473.jpg',
    '/src/assets/images/pk_penthouse_bedroom_1797761708297.jpg',
    '/src/assets/images/pk_modern_lounge_1797761706665.jpg',
    '/src/assets/images/pk_rooftop_terrace_1797761739722.jpg',
    '/src/assets/images/pk_luxury_kitchen_1797761709833.jpg',
  ],
  [PropertyCategory.HOUSE]: [
    '/src/assets/images/lhr_villa_modern_1797759705345.jpg',
    '/src/assets/images/pk_spanish_villa_1797761709495.jpg',
    '/src/assets/images/pk_margalla_house_1797761724489.jpg',
    '/src/assets/images/pk_courtyard_estate_1797761741467.jpg',
    '/src/assets/images/pk_modern_lounge_1797761706665.jpg',
    '/src/assets/images/pk_luxury_kitchen_1797761709833.jpg',
  ],
  [PropertyCategory.COMMERCIAL]: [
    '/src/assets/images/isb_corporate_tower_1797759705681.jpg',
    '/src/assets/images/pk_commercial_plaza_1797761725350.jpg',
    '/src/assets/images/pk_office_interior_1797761739654.jpg',
  ],
  [PropertyCategory.RETAIL]: [
    '/src/assets/images/rwp_retail_arcade_1797759705849.jpg',
    '/src/assets/images/pk_showroom_atrium_1797761740368.jpg',
    '/src/assets/images/pk_commercial_plaza_1797761725350.jpg',
  ],
  [PropertyCategory.SHOWROOM]: [
    '/src/assets/images/pk_showroom_atrium_1797761740368.jpg',
    '/src/assets/images/rwp_retail_arcade_1797759705849.jpg',
    '/src/assets/images/pk_commercial_plaza_1797761725350.jpg',
  ],
  [PropertyCategory.WAREHOUSE]: [
    '/src/assets/images/fsd_industrial_warehouse_1797759705524.jpg',
    '/src/assets/images/pk_commercial_plaza_1797761725350.jpg',
  ],
  [PropertyCategory.PLOT]: [
    '/src/assets/images/pk_residential_plot_1797761725291.jpg',
    '/src/assets/images/pk_margalla_house_1797761724489.jpg',
    '/src/assets/images/pk_courtyard_estate_1797761741467.jpg',
  ],
};

const FLAT_LOCALITIES = PAKISTAN_GEOGRAPHY.flatMap((prov) =>
  prov.cities.flatMap((city) =>
    city.colonies.map((col) => ({
      province: prov.name,
      city: city.name,
      lat: city.lat,
      lng: city.lng,
      colony: col.name,
      zoneType: col.zoneType,
    }))
  )
);

const CATEGORIES: PropertyCategory[] = [
  PropertyCategory.APARTMENT,
  PropertyCategory.HOUSE,
  PropertyCategory.COMMERCIAL,
  PropertyCategory.RETAIL,
  PropertyCategory.HOUSE,
  PropertyCategory.APARTMENT,
  PropertyCategory.PLOT,
  PropertyCategory.SHOWROOM,
  PropertyCategory.WAREHOUSE,
];

const APT_NAMES = [
  'Skyline Residency',
  'Ocean Crest Tower',
  'Pearl Courtyard',
  'Margalla Heights',
  'Canal View Suites',
  'Signature Grand',
  'Emerald Apartments',
  'Royal Terrace',
  'Horizon Plaza Homes',
  'Serene Gardens',
];

const HOUSE_NAMES = [
  'Executive Villa',
  'Spanish Courtyard House',
  'Corner Designer Bungalow',
  'Modern Family Residence',
  'Park-Facing Residence',
  'Boulevard Luxury Home',
  'Heritage Terrace Villa',
  'Garden View House',
];

const COMMERCIAL_NAMES = [
  'Nexus Corporate Suite',
  'Tech Tower Floor',
  'Executive Business Center',
  'Meridian Office Wing',
  'Capital Trade Suite',
  'Central Atrium Office',
];

const RETAIL_NAMES = [
  'Arcade Corner Shop',
  'Grand Promenade Unit',
  'Main Boulevard Outlet',
  'City Walk Retail Bay',
  'Commercial Plaza Shop',
];

const SHOWROOM_NAMES = [
  'Flagship Display Showroom',
  'Double-Height Glass Showroom',
  'Main Road Auto & Retail Hall',
  'Boulevard Corner Showroom',
];

const WAREHOUSE_NAMES = [
  'Industrial Logistics Bay',
  'Covered Storage & Yard',
  'Motorway Access Depot',
  'Export Zone Warehouse',
];

const PLOT_NAMES = [
  'Corner Residential Plot',
  'Park-Facing Boulevard Plot',
  'Commercial Main Road Plot',
  'Masterplan Ready Plot',
];

const FURNISHING_OPTS: Array<'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED'> = [
  'FURNISHED',
  'SEMI_FURNISHED',
  'UNFURNISHED',
];

const CITY_UTILITIES: Record<string, string[]> = {
  Karachi: ['K-Electric Power', 'SSGC Gas', 'Water Line & Boring', 'Fiber Internet', 'Standby Generator'],
  Lahore: ['LESCO Electricity', 'SNGPL Gas', 'Clean Water Supply', 'Fiber Internet', 'Solar Net-Metering'],
  Islamabad: ['IESCO Power', 'SNGPL Gas', 'CDA Water Supply', 'Fiber Internet', 'Solar Backup Ready'],
  Rawalpindi: ['IESCO Power', 'SNGPL Gas', 'Tube-Well Water', 'Fiber Internet', 'UPS Wiring'],
  Faisalabad: ['FESCO Power', 'SNGPL Gas', 'Water Supply', 'Industrial Fiber', '3-Phase Meter'],
  default: ['Grid Electricity', 'Natural Gas Line', 'Municipal Water', 'Broadband Fiber', 'Backup Solar Ready'],
};

const CITY_AMENITIES: Record<string, string[]> = {
  Karachi: ['Main Arterial Boulevard (0.5 km)', 'Hospital & Pharmacy (1.4 km)', 'Supermarket & Dining (0.8 km)', 'Mosque & Community Park (0.4 km)'],
  Lahore: ['Ring Road Approach (2.1 km)', 'Top Schools & Colleges (1.2 km)', 'Commercial Market (0.7 km)', 'Family Park & Jogging Track (0.3 km)'],
  Islamabad: ['Metro / Expressway Link (1.0 km)', 'Markaz Shopping Area (0.6 km)', 'Medical Center (1.5 km)', 'Green Belt & Walking Trail (0.3 km)'],
  default: ['Main Commercial Market (0.6 km)', 'Hospital & Clinic (1.8 km)', 'School & Mosque (0.5 km)', 'Public Transport Stop (0.9 km)'],
};

function cityMultiplier(city: string): number {
  if (city === 'Karachi' || city === 'Lahore' || city === 'Islamabad') return 1.25;
  if (city === 'Rawalpindi' || city === 'Faisalabad' || city === 'Multan' || city === 'Sialkot') return 0.92;
  return 0.78;
}

function buildAgencyEmail(brandName: string, code: string): string {
  const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14);
  return `desk+${slug || code.toLowerCase()}@demo.estateos.pk`;
}

function toWhatsappDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.startsWith('92') ? digits : `92${digits.replace(/^0/, '')}`;
}

export function getAgencyByIdPublic(id: string): AgencyRecord | null {
  const flagship = FLAGSHIP_AGENCIES.find((a) => a.id === id);
  if (flagship) return flagship;
  if (id.startsWith('ag-syn-')) {
    const idx = Number(id.replace('ag-syn-', ''));
    if (Number.isInteger(idx) && idx >= 0 && idx < TOTAL_SYNTHETIC_AGENCIES) {
      return generateSyntheticAgencyAt(idx);
    }
  }
  return null;
}

export function enrichAgencyPublic(ag: AgencyRecord) {
  return {
    ...ag,
    email: buildAgencyEmail(ag.brandName, ag.agencyCode),
    whatsapp: toWhatsappDigits(ag.phoneMasked),
    officeHours: 'Mon – Sat · 10:00 AM – 7:00 PM PKT',
    activeListingsCount: ag.id.startsWith('ag-syn-') ? 8 + (Number(ag.id.slice(-3)) % 34) : 42,
  };
}

function rotatedGallery(cat: PropertyCategory, idx: number): string[] {
  const pool = LOCAL_GALLERY[cat] || LOCAL_GALLERY[PropertyCategory.APARTMENT];
  const out: string[] = [];
  const count = Math.min(pool.length, 4);
  for (let i = 0; i < count; i++) {
    out.push(pool[(idx + i) % pool.length]);
  }
  return out;
}

function buildTitleAndSize(cat: PropertyCategory, idx: number, colony: string) {
  if (cat === PropertyCategory.APARTMENT) {
    const beds = 1 + (idx % 4);
    const name = APT_NAMES[idx % APT_NAMES.length];
    const sqFt = 950 + beds * 480 + (idx % 5) * 90;
    return {
      title: `${name} — Unit ${(idx % 24) + 1}${String.fromCharCode(65 + (idx % 4))}`,
      unitLabel: `${beds}-Bed Modern Apartment`,
      areaLabel: `${sqFt.toLocaleString('en-US')} sq ft`,
      bedrooms: beds,
      bathrooms: Math.min(beds + 1, 5),
      parkingSpaces: beds >= 3 ? 2 : 1,
      floorLevel: `Floor ${1 + (idx % 14)}`,
      baseRent: 65000 + beds * 38000 + (idx % 7) * 8500,
      baseSale: 14500000 + beds * 9200000 + (idx % 6) * 2400000,
    };
  }
  if (cat === PropertyCategory.HOUSE) {
    const sizes = [
      { label: '5 Marla (1,125 sq ft)', beds: 3, mult: 0.72 },
      { label: '10 Marla (2,250 sq ft)', beds: 4, mult: 1.0 },
      { label: '1 Kanal (4,500 sq ft)', beds: 5, mult: 1.65 },
      { label: '2 Kanal (9,000 sq ft)', beds: 6, mult: 2.6 },
    ];
    const sz = sizes[idx % sizes.length];
    const name = HOUSE_NAMES[idx % HOUSE_NAMES.length];
    return {
      title: `${name} — ${colony.split(' ')[0]} #${(idx % 180) + 1}`,
      unitLabel: `${sz.label.split(' (')[0]} Residence`,
      areaLabel: sz.label,
      bedrooms: sz.beds,
      bathrooms: sz.beds + 1,
      parkingSpaces: sz.beds >= 5 ? 3 : 2,
      floorLevel: idx % 3 === 0 ? 'Single Storey' : 'Double Storey + Basement',
      baseRent: Math.round((165000 + (idx % 5) * 18000) * sz.mult),
      baseSale: Math.round((42000000 + (idx % 6) * 3500000) * sz.mult),
    };
  }
  if (cat === PropertyCategory.COMMERCIAL) {
    const sqFt = 1200 + (idx % 8) * 450;
    return {
      title: `${COMMERCIAL_NAMES[idx % COMMERCIAL_NAMES.length]} ${(idx % 12) + 2}0${idx % 9}`,
      unitLabel: 'Grade-A Corporate Office',
      areaLabel: `${sqFt.toLocaleString('en-US')} sq ft`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 2 + (idx % 4),
      floorLevel: `Floor ${2 + (idx % 11)}`,
      baseRent: Math.round(sqFt * 125),
      baseSale: Math.round(sqFt * 28000),
    };
  }
  if (cat === PropertyCategory.RETAIL) {
    const sqFt = 380 + (idx % 6) * 140;
    return {
      title: `${RETAIL_NAMES[idx % RETAIL_NAMES.length]} G-${String((idx % 40) + 1).padStart(2, '0')}`,
      unitLabel: 'Prime Ground-Floor Retail',
      areaLabel: `${sqFt.toLocaleString('en-US')} sq ft`,
      bedrooms: 0,
      bathrooms: 1,
      parkingSpaces: 1,
      floorLevel: 'Ground Floor',
      baseRent: Math.round(sqFt * 165),
      baseSale: Math.round(sqFt * 42000),
    };
  }
  if (cat === PropertyCategory.SHOWROOM) {
    const sqFt = 1800 + (idx % 6) * 550;
    return {
      title: `${SHOWROOM_NAMES[idx % SHOWROOM_NAMES.length]} #${(idx % 45) + 1}`,
      unitLabel: 'Wide-Span Commercial Showroom',
      areaLabel: `${sqFt.toLocaleString('en-US')} sq ft`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 4,
      floorLevel: 'Ground + Mezzanine',
      baseRent: Math.round(sqFt * 115),
      baseSale: Math.round(sqFt * 31000),
    };
  }
  if (cat === PropertyCategory.WAREHOUSE) {
    const kanal = 1 + (idx % 5);
    return {
      title: `${WAREHOUSE_NAMES[idx % WAREHOUSE_NAMES.length]} W-${(idx % 90) + 1}`,
      unitLabel: 'Industrial Storage & Loading Yard',
      areaLabel: `${kanal} Kanal Covered`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 5,
      floorLevel: 'Single-Span Industrial',
      baseRent: kanal * 145000 + (idx % 4) * 25000,
      baseSale: kanal * 34000000,
    };
  }
  const plotSizes = ['5 Marla', '10 Marla', '1 Kanal', '500 sq yd'];
  const pSize = plotSizes[idx % plotSizes.length];
  const pMult = pSize === '5 Marla' ? 0.55 : pSize === '10 Marla' ? 0.95 : 1.7;
  return {
    title: `${PLOT_NAMES[idx % PLOT_NAMES.length]} P-${(idx % 300) + 1}`,
    unitLabel: `${pSize} Developed Plot`,
    areaLabel: pSize,
    bedrooms: 0,
    bathrooms: 0,
    parkingSpaces: 0,
    floorLevel: 'Open Land',
    baseRent: 0,
    baseSale: Math.round((28500000 + (idx % 8) * 2800000) * pMult),
  };
}

export function generateCatalogPropertyAt(index: number): PropertyRecord {
  const loc = FLAT_LOCALITIES[index % FLAT_LOCALITIES.length];
  const cat = CATEGORIES[index % CATEGORIES.length];
  const mode: ListingMode =
    cat === PropertyCategory.PLOT
      ? ListingMode.SALE
      : index % 5 === 0
        ? ListingMode.BOTH
        : index % 2 === 0
          ? ListingMode.RENT
          : ListingMode.SALE;

  const agency =
    index < FLAGSHIP_AGENCIES.length * 10
      ? FLAGSHIP_AGENCIES[index % FLAGSHIP_AGENCIES.length]
      : generateSyntheticAgencyAt(index % TOTAL_SYNTHETIC_AGENCIES);

  const spec = buildTitleAndSize(cat, index, loc.colony);
  const mult = cityMultiplier(loc.city);
  const monthlyRentPkr = mode === ListingMode.SALE ? 0 : Math.round((spec.baseRent * mult) / 1000) * 1000;
  const salePricePkr = mode === ListingMode.RENT ? monthlyRentPkr : Math.round((spec.baseSale * mult) / 100000) * 100000;

  const jitterLat = Number((loc.lat + (((index * 11) % 97) - 48) * 0.0012).toFixed(6));
  const jitterLng = Number((loc.lng + (((index * 17) % 97) - 48) * 0.0012).toFixed(6));
  const gallery = rotatedGallery(cat, index);
  const furnishing = FURNISHING_OPTS[index % FURNISHING_OPTS.length];
  const yearBuilt = 2015 + (index % 12);

  const utilities = CITY_UTILITIES[loc.city] || CITY_UTILITIES.default;
  const amenities = CITY_AMENITIES[loc.city] || CITY_AMENITIES.default;
  const features = [
    cat === PropertyCategory.PLOT ? 'Clear Society Allotment' : '24/7 Gated Security',
    mode === ListingMode.RENT ? 'Flexible 12-Month Lease' : 'Registry & Transfer Ready',
    furnishing === 'FURNISHED' ? 'Ready-to-Move Interiors' : 'Modern Tile & Ceiling Work',
    spec.parkingSpaces > 0 ? `Dedicated Parking (${spec.parkingSpaces} bays)` : 'Wide Asphalt Boulevard Access',
    'CCTV Street Monitoring',
    'Backup Power Provision',
  ];

  const createdDay = 1 + (index % 28);
  const createdMonth = 1 + (index % 12);
  const createdAt = `2026-${String(createdMonth).padStart(2, '0')}-${String(createdDay).padStart(2, '0')}T09:00:00Z`;

  return {
    id: `prop-cat-${String(index + 1).padStart(5, '0')}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    title: spec.title,
    unitLabel: spec.unitLabel,
    category: cat,
    listingMode: mode,
    pricePkr: salePricePkr,
    monthlyRentPkr,
    securityDepositPkr: monthlyRentPkr > 0 ? monthlyRentPkr * 2 : 0,
    areaLabel: spec.areaLabel,
    bedrooms: spec.bedrooms,
    bathrooms: spec.bathrooms,
    parkingSpaces: spec.parkingSpaces,
    floorLevel: spec.floorLevel,
    yearBuilt,
    furnishing,
    utilities,
    features,
    province: loc.province,
    city: loc.city,
    colony: loc.colony,
    formattedAddress: `Plot ${(index % 350) + 1}, ${loc.colony}, ${loc.city}, ${loc.province}`,
    latitude: jitterLat,
    longitude: jitterLng,
    placeId: `ChIJ-demo-cat-${index + 1}`,
    serviceRadiusKm: 12 + (index % 15),
    imageUrl: gallery[0],
    gallery,
    fallbackCategory: cat,
    landlordName: `${agency.brandName} Managed Portfolio`,
    tenantName: null,
    status: 'LISTED',
    highlightNote: `${spec.floorLevel} · ${furnishing.replace('_', ' ')} · Built ${yearBuilt}`,
    description: `Spacious ${spec.unitLabel.toLowerCase()} located in the sought-after ${loc.colony} neighborhood of ${loc.city}, ${loc.province}. Offering ${spec.areaLabel} of well-planned space, reliable utilities, proximity to major commercial hubs, and direct management support by ${agency.brandName}. All demo listing specs and prices are clearly attributed as DEMO_DATA.`,
    nearbyAmenities: amenities,
    agencyPhone: agency.phoneMasked,
    agencyWhatsapp: toWhatsappDigits(agency.phoneMasked),
    agencyEmail: buildAgencyEmail(agency.brandName, agency.agencyCode),
    agencyLicense: agency.licenseNo,
    isSynthetic: true,
    sourceName: 'DEMO_DATA',
    createdAt,
  };
}

export function enrichFlagshipProperty(p: PropertyRecord): PropertyRecord {
  const agency = FLAGSHIP_AGENCIES.find((a) => a.id === p.agencyId) ?? FLAGSHIP_AGENCIES[0];
  const gallery = p.gallery?.length
    ? p.gallery
    : [p.imageUrl, ...LOCAL_GALLERY[p.category].filter((img) => img !== p.imageUrl)].slice(0, 4);
  return {
    ...p,
    gallery,
    parkingSpaces: p.parkingSpaces ?? (p.category === PropertyCategory.PLOT ? 0 : 2),
    floorLevel: p.floorLevel ?? (p.category === PropertyCategory.APARTMENT ? 'Floor 14' : 'Double Storey'),
    yearBuilt: p.yearBuilt ?? 2023,
    furnishing: p.furnishing ?? 'SEMI_FURNISHED',
    securityDepositPkr: p.securityDepositPkr ?? (p.monthlyRentPkr ? p.monthlyRentPkr * 2 : 0),
    utilities: p.utilities ?? (CITY_UTILITIES[p.city] || CITY_UTILITIES.default),
    features: p.features ?? [
      'Verified Flagship Portfolio Listing',
      '24/7 Gated Security & CCTV',
      'Backup Power Provision',
      'Direct Agency Viewing Scheduling',
    ],
    description:
      p.description ??
      `Flagship ${p.unitLabel.toLowerCase()} in ${p.colony}, ${p.city} (${p.areaLabel}). Professionally managed by ${agency.brandName} with transparent documentation, append-only escrow ledger support, and 3D satellite location pin.`,
    agencyPhone: agency.phoneMasked,
    agencyWhatsapp: toWhatsappDigits(agency.phoneMasked),
    agencyEmail: buildAgencyEmail(agency.brandName, agency.agencyCode),
    agencyLicense: agency.licenseNo,
  };
}

export function getCatalogPropertyById(id: string): PropertyRecord | null {
  if (!id.startsWith('prop-cat-')) return null;
  const idx = Number(id.replace('prop-cat-', '')) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_CATALOG_PROPERTIES) return null;
  return generateCatalogPropertyAt(idx);
}

export interface CatalogQueryParams {
  page: number;
  limit: number;
  province?: string;
  city?: string;
  colony?: string;
  category?: string;
  mode?: string;
  q?: string;
  agencyId?: string;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  sort?: string;
}

export function queryAllPublicListings(
  flagshipList: PropertyRecord[],
  params: CatalogQueryParams
) {
  const province = (params.province || '').trim().toLowerCase();
  const city = (params.city || '').trim().toLowerCase();
  const colony = (params.colony || '').trim().toLowerCase();
  const category = (params.category || '').trim().toUpperCase();
  const mode = (params.mode || '').trim().toUpperCase();
  const q = (params.q || '').trim().toLowerCase();
  const agencyId = (params.agencyId || '').trim();
  const minPrice = params.minPrice && params.minPrice > 0 ? params.minPrice : 0;
  const maxPrice = params.maxPrice && params.maxPrice > 0 ? params.maxPrice : Infinity;
  const minBeds = params.minBeds && params.minBeds > 0 ? params.minBeds : 0;
  const sort = params.sort || 'newest';

  const matches = (p: PropertyRecord): boolean => {
    if (p.status === 'ARCHIVED') return false;
    if (province && p.province.toLowerCase() !== province) return false;
    if (city && p.city.toLowerCase() !== city) return false;
    if (colony && !p.colony.toLowerCase().includes(colony)) return false;
    if (category && category !== 'ALL' && p.category !== category) return false;
    if (mode && mode !== 'ALL' && p.listingMode !== mode && p.listingMode !== ListingMode.BOTH) return false;
    if (agencyId && p.agencyId !== agencyId) return false;
    const effectivePrice = mode === 'RENT' ? p.monthlyRentPkr || p.pricePkr : p.pricePkr;
    if (effectivePrice < minPrice || effectivePrice > maxPrice) return false;
    if (minBeds > 0 && p.bedrooms < minBeds) return false;
    if (
      q &&
      !`${p.title} ${p.city} ${p.colony} ${p.province} ${p.agencyName} ${p.unitLabel} ${p.category}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  };

  const page = Math.max(1, params.page);
  const limit = Math.min(60, Math.max(1, params.limit));
  const startOffset = (page - 1) * limit;
  const totalAvailable = flagshipList.length + TOTAL_CATALOG_PROPERTIES;

  const hasFilter = Boolean(
    province || city || colony || (category && category !== 'ALL') || (mode && mode !== 'ALL') ||
    q || agencyId || minPrice > 0 || maxPrice < Infinity || minBeds > 0 || sort !== 'newest'
  );

  // Fast direct-slice path when browsing default page 1..N without filters
  if (!hasFilter) {
    const items: PropertyRecord[] = [];
    for (let i = startOffset; i < Math.min(startOffset + limit, totalAvailable); i++) {
      if (i < flagshipList.length) {
        items.push({ ...enrichFlagshipProperty(flagshipList[i]), tenantName: null });
      } else {
        items.push({ ...generateCatalogPropertyAt(i - flagshipList.length), tenantName: null });
      }
    }
    return {
      total: totalAvailable,
      page,
      limit,
      totalPages: Math.ceil(totalAvailable / limit),
      uniquePhotoAssets: Object.values(CORE_MEDIA).length - 1 + 12,
      items,
    };
  }

  // Filtered / sorted scan over flagship + 5,000 catalog
  const allMatched: PropertyRecord[] = [];
  for (const fp of flagshipList) {
    const enriched = enrichFlagshipProperty(fp);
    if (matches(enriched)) allMatched.push({ ...enriched, tenantName: null });
  }
  for (let i = 0; i < TOTAL_CATALOG_PROPERTIES; i++) {
    const cp = generateCatalogPropertyAt(i);
    if (matches(cp)) allMatched.push({ ...cp, tenantName: null });
  }

  if (sort === 'price_asc') {
    allMatched.sort((a, b) => (mode === 'RENT' ? a.monthlyRentPkr - b.monthlyRentPkr : a.pricePkr - b.pricePkr));
  } else if (sort === 'price_desc') {
    allMatched.sort((a, b) => (mode === 'RENT' ? b.monthlyRentPkr - a.monthlyRentPkr : b.pricePkr - a.pricePkr));
  } else if (sort === 'newest') {
    allMatched.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }

  return {
    total: allMatched.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(allMatched.length / limit)),
    uniquePhotoAssets: 17,
    items: allMatched.slice(startOffset, startOffset + limit),
  };
}
