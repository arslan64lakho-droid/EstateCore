import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;

interface RegionDef {
  province: string;
  provinceCode: string;
  city: string;
  lat: number;
  lng: number;
  colonies: string[];
}

export const PAKISTAN_SEED_REGIONS: RegionDef[] = [
  {
    province: 'Sindh',
    provinceCode: 'SD',
    city: 'Karachi',
    lat: 24.8607,
    lng: 67.0011,
    colonies: ['Clifton Block 4', 'DHA Phase 8', 'PECHS', 'Gulistan-e-Jauhar', 'Bahria Town Karachi'],
  },
  {
    province: 'Punjab',
    provinceCode: 'PB',
    city: 'Lahore',
    lat: 31.5204,
    lng: 74.3587,
    colonies: ['DHA Phase 5', 'Gulberg III', 'Model Town', 'Johar Town', 'Bahria Town Lahore'],
  },
  {
    province: 'Islamabad Capital Territory',
    provinceCode: 'ICT',
    city: 'Islamabad',
    lat: 33.6844,
    lng: 73.0479,
    colonies: ['F-7 Markaz', 'E-11/2', 'Blue Area', 'G-13', 'DHA Phase 2'],
  },
  {
    province: 'Punjab',
    provinceCode: 'PB',
    city: 'Rawalpindi',
    lat: 33.5651,
    lng: 73.0169,
    colonies: ['Chaklala Scheme III', 'Bahria Town Phase 7', 'Satellite Town', 'Westridge'],
  },
  {
    province: 'Punjab',
    provinceCode: 'PB',
    city: 'Faisalabad',
    lat: 31.4504,
    lng: 73.135,
    colonies: ['East Canal Road', 'Kohinoor City', 'Peoples Colony', 'Madina Town'],
  },
  {
    province: 'Punjab',
    provinceCode: 'PB',
    city: 'Multan',
    lat: 30.1575,
    lng: 71.5249,
    colonies: ['Bosan Road', 'DHA Multan', 'Gulgasht Colony', 'Model Town Multan'],
  },
  {
    province: 'Khyber Pakhtunkhwa',
    provinceCode: 'KP',
    city: 'Peshawar',
    lat: 34.0151,
    lng: 71.5249,
    colonies: ['Hayatabad Phase 3', 'University Town', 'Peshawar Cantt', 'Regi Model Town'],
  },
  {
    province: 'Punjab',
    provinceCode: 'PB',
    city: 'Sialkot',
    lat: 32.4945,
    lng: 74.5229,
    colonies: ['Sialkot Cantt', 'Model Town Sialkot', 'Kashmir Road', 'Defence Road'],
  },
  {
    province: 'Sindh',
    provinceCode: 'SD',
    city: 'Hyderabad',
    lat: 25.396,
    lng: 68.3578,
    colonies: ['Qasimabad Phase 2', 'Latifabad Unit 7', 'Hyderabad Cantt', 'Auto Bhan Road'],
  },
  {
    province: 'Balochistan',
    provinceCode: 'BA',
    city: 'Quetta',
    lat: 30.1798,
    lng: 66.975,
    colonies: ['Jinnah Town', 'Quetta Cantt', 'Satellite Town', 'Chiltan Housing'],
  },
  {
    province: 'Gilgit-Baltistan',
    provinceCode: 'GB',
    city: 'Gilgit',
    lat: 35.9208,
    lng: 74.308,
    colonies: ['Jutial', 'Konodas', 'Danyore'],
  },
  {
    province: 'Azad Jammu & Kashmir',
    provinceCode: 'AJK',
    city: 'Muzaffarabad',
    lat: 34.37,
    lng: 73.4711,
    colonies: ['Upper Adda', 'Lower Plate', 'Chattar'],
  },
];

const CATEGORIES = ['APARTMENT', 'HOUSE', 'COMMERCIAL', 'RETAIL', 'WAREHOUSE'] as const;
const MODES = ['RENT', 'SALE', 'BOTH'] as const;

const IMAGE_BY_CATEGORY: Record<string, string> = {
  APARTMENT: '/assets/properties/khi-apartment-luxury.jpg',
  HOUSE: '/assets/properties/lhr-villa-modern.jpg',
  COMMERCIAL: '/assets/properties/isb-corporate-tower.jpg',
  RETAIL: '/assets/properties/rwp-retail-arcade.jpg',
  WAREHOUSE: '/assets/properties/fsd-industrial-warehouse.jpg',
};

function jitter(base: number, idx: number): number {
  const offset = ((idx % 97) - 48) * 0.0018;
  return Number((base + offset).toFixed(6));
}

async function seedGeography(client: import('pg').PoolClient) {
  const colonyIdsByCity = new Map<string, string[]>();

  for (const r of PAKISTAN_SEED_REGIONS) {
    const provRes = await client.query(
      `INSERT INTO provinces (code, name) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET code = EXCLUDED.code
       RETURNING id`,
      [r.provinceCode, r.province]
    );
    const provinceId = provRes.rows[0].id as string;

    const cityRes = await client.query(
      `INSERT INTO cities (province_id, name, district, latitude, longitude)
       VALUES ($1, $2, $2, $3, $4)
       ON CONFLICT (province_id, name) DO UPDATE SET latitude = EXCLUDED.latitude
       RETURNING id`,
      [provinceId, r.city, r.lat, r.lng]
    );
    const cityId = cityRes.rows[0].id as string;

    const ids: string[] = [];
    for (const colony of r.colonies) {
      const zoneType = colony.includes('Phase')
        ? 'PHASE'
        : colony.includes('Block')
          ? 'BLOCK'
          : colony.includes('Sector') || /^[A-I]-\d/.test(colony)
            ? 'SECTOR'
            : 'SOCIETY';
      const colRes = await client.query(
        `INSERT INTO colonies (city_id, name, zone_type)
         VALUES ($1, $2, $3)
         ON CONFLICT (city_id, name) DO UPDATE SET zone_type = EXCLUDED.zone_type
         RETURNING id`,
        [cityId, colony, zoneType]
      );
      ids.push(colRes.rows[0].id as string);
    }
    colonyIdsByCity.set(r.city, ids);
  }
  return colonyIdsByCity;
}

export async function seedScale(totalAgencies = 10000, batchSize = 500) {
  if (!DATABASE_URL) {
    console.log(
      '[EstateOS seed-scale] DATABASE_URL is not set — running dry-run verification for',
      totalAgencies,
      'synthetic agencies (is_synthetic=true, source=DEMO_DATA).'
    );
    console.log('[EstateOS seed-scale] Regions covered:', PAKISTAN_SEED_REGIONS.length);
    console.log('[EstateOS seed-scale] To write to PostgreSQL, set DATABASE_URL and re-run npm run seed:scale.');
    return;
  }

  const pool = new Pool({ connectionString: DATABASE_URL });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const colonyMap = await seedGeography(client);

    for (let start = 1; start <= totalAgencies; start += batchSize) {
      const end = Math.min(start + batchSize - 1, totalAgencies);
      const values: unknown[] = [];
      const placeholders: string[] = [];

      for (let i = start; i <= end; i++) {
        const code = `DEMO-AG-${String(i).padStart(5, '0')}`;
        const region = PAKISTAN_SEED_REGIONS[i % PAKISTAN_SEED_REGIONS.length];
        const brand = `[DEMO_DATA] ${region.city} Realty #${i}`;
        const legal = `${brand} Pvt Ltd`;
        const lic = `PK-LIC-${100000 + i}`;
        const ntn = `NTN-XXXX-${String(i % 9999).padStart(4, '0')}`;
        const tier = i % 10 === 0 ? 'ENTERPRISE' : i % 3 === 0 ? 'PRO' : 'STARTER';
        const comm = Number((4 + (i % 4) * 0.5).toFixed(2));

        const baseIdx = (i - start) * 7;
        placeholders.push(
          `($${baseIdx + 1},$${baseIdx + 2},$${baseIdx + 3},$${baseIdx + 4},$${baseIdx + 5},$${baseIdx + 6},$${baseIdx + 7},TRUE,'DEMO_DATA')`
        );
        values.push(code, legal, brand, lic, ntn, tier, comm);
      }

      const inserted = await client.query(
        `INSERT INTO agencies
          (agency_code, legal_name, brand_name, license_no, ntn_masked, plan_tier, commission_pct, is_synthetic, source_name)
         VALUES ${placeholders.join(',')}
         ON CONFLICT (agency_code) DO NOTHING
         RETURNING id, agency_code`,
        values
      );

      for (let idx = 0; idx < inserted.rows.length; idx++) {
        const ag = inserted.rows[idx] as { id: string; agency_code: string };
        const globalIdx = start + idx;
        const region = PAKISTAN_SEED_REGIONS[globalIdx % PAKISTAN_SEED_REGIONS.length];
        const colonies = colonyMap.get(region.city) ?? [];
        const colonyName = region.colonies[globalIdx % region.colonies.length];
        const colonyId = colonies[globalIdx % Math.max(colonies.length, 1)] ?? null;
        const lat = jitter(region.lat, globalIdx);
        const lng = jitter(region.lng, globalIdx * 3);
        const addr = `Plot ${globalIdx}, ${colonyName}, ${region.city} (DEMO_DATA)`;
        const phoneMasked = `+92-3XX-XXXX${String(globalIdx % 1000).padStart(3, '0')}`;

        await client.query(
          `INSERT INTO agency_branches
            (agency_id, colony_id, branch_name, is_hq, formatted_address, latitude, longitude, phone_masked, is_synthetic)
           VALUES ($1,$2,$3,TRUE,$4,$5,$6,$7,TRUE)`,
          [ag.id, colonyId, `${region.city} HQ`, addr, lat, lng, phoneMasked]
        );

        const cat = CATEGORIES[globalIdx % CATEGORIES.length];
        const mode = MODES[globalIdx % MODES.length];
        const price =
          mode === 'SALE' ? 18000000 + (globalIdx % 50) * 1500000 : 85000 + (globalIdx % 30) * 12000;

        const propRes = await client.query(
          `INSERT INTO properties
            (agency_id, colony_id, title, category, listing_mode, price_pkr, area_label, formatted_address, province, city, colony, latitude, longitude, image_url, is_synthetic, source_name)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,TRUE,'DEMO_DATA')
           RETURNING id`,
          [
            ag.id,
            colonyId,
            `${region.city} ${cat} Listing #${globalIdx}`,
            cat,
            mode,
            price,
            cat === 'WAREHOUSE' ? '2 Kanal Yard' : cat === 'HOUSE' ? '1 Kanal' : '1,850 sq ft',
            addr,
            region.province,
            region.city,
            colonyName,
            lat,
            lng,
            IMAGE_BY_CATEGORY[cat],
          ]
        );

        const unitRes = await client.query(
          `INSERT INTO units (agency_id, property_id, unit_code, occupancy_status, monthly_rent_pkr)
           VALUES ($1,$2,$3,$4,$5)
           RETURNING id`,
          [ag.id, propRes.rows[0].id, `U-${globalIdx}`, mode === 'SALE' ? 'VACANT' : 'OCCUPIED', mode === 'SALE' ? 0 : price]
        );

        await client.query(
          `INSERT INTO ledger_entries (agency_id, entry_type, amount_pkr, reference_no, note, is_synthetic)
           VALUES ($1,'DEPOSIT_HELD',$2,$3,'Synthetic opening deposit entry',TRUE)`,
          [ag.id, mode === 'SALE' ? 500000 : price * 2, `DEP-${globalIdx}`]
        );

        if (globalIdx % 50 === 0) {
          await client.query(
            `INSERT INTO audit_logs (agency_id, actor_role, action, entity_type, entity_id, metadata_json)
             VALUES ($1,'SYSTEM','SEED_SYNTHETIC_AGENCY','unit',$2,$3::jsonb)`,
            [ag.id, unitRes.rows[0].id, JSON.stringify({ source: 'DEMO_DATA', batch: start })]
          );
        }
      }

      console.log(`Seeded synthetic agencies ${start}..${end}`);
    }

    await client.query('COMMIT');
    console.log('Completed EstateOS 10,000+ scale seed.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

const isMain = process.argv[1]?.includes('seed-scale');
if (isMain) {
  const countArg = Number(process.argv[2] ?? '10000');
  const count = Number.isFinite(countArg) && countArg > 0 ? Math.min(countArg, 50000) : 10000;
  seedScale(count, 500).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
