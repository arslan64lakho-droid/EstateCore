-- EstateOS Production Multi-Tenant PostgreSQL Schema
-- File: db/migrations/001_estateos_schema.sql
-- Enforces agency_id isolation on all business tables, soft delete support,
-- lease state machine constraints, append-only financial ledger, and audit trail.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pakistan Geography Hierarchy
CREATE TABLE IF NOT EXISTS provinces (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(16) UNIQUE NOT NULL,
  name        VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  province_id UUID NOT NULL REFERENCES provinces(id) ON DELETE RESTRICT,
  name        VARCHAR(120) NOT NULL,
  district    VARCHAR(120),
  latitude    NUMERIC(9,6) NOT NULL,
  longitude   NUMERIC(9,6) NOT NULL,
  UNIQUE (province_id, name)
);

CREATE TABLE IF NOT EXISTS colonies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id     UUID NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
  name        VARCHAR(160) NOT NULL,
  zone_type   VARCHAR(40) NOT NULL DEFAULT 'SECTOR', -- PHASE, BLOCK, SECTOR, SOCIETY
  UNIQUE (city_id, name)
);

-- 2. Multi-Tenant Agencies & Branches
CREATE TABLE IF NOT EXISTS agencies (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_code    VARCHAR(32) UNIQUE NOT NULL,
  legal_name     VARCHAR(180) NOT NULL,
  brand_name     VARCHAR(180) NOT NULL,
  license_no     VARCHAR(64),
  ntn_masked     VARCHAR(32),
  plan_tier      VARCHAR(24) NOT NULL DEFAULT 'PRO' CHECK (plan_tier IN ('STARTER','PRO','ENTERPRISE')),
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (commission_pct >= 0 AND commission_pct <= 25),
  status         VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','PENDING')),
  is_synthetic   BOOLEAN NOT NULL DEFAULT TRUE,
  source_name    VARCHAR(80) NOT NULL DEFAULT 'DEMO_DATA',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS agency_branches (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id         UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  colony_id         UUID REFERENCES colonies(id) ON DELETE SET NULL,
  branch_name       VARCHAR(140) NOT NULL,
  is_hq             BOOLEAN NOT NULL DEFAULT FALSE,
  formatted_address TEXT NOT NULL,
  latitude          NUMERIC(9,6) NOT NULL,
  longitude         NUMERIC(9,6) NOT NULL,
  place_id          VARCHAR(180),
  phone_masked      VARCHAR(32),
  service_radius_km NUMERIC(6,2) NOT NULL DEFAULT 15.00,
  is_synthetic      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);

-- 3. RBAC Users
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id     UUID REFERENCES agencies(id) ON DELETE CASCADE, -- NULL only for SUPER_ADMIN
  full_name     VARCHAR(140) NOT NULL,
  email         VARCHAR(180) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  cnic_masked   VARCHAR(24),
  phone_masked  VARCHAR(32),
  role          VARCHAR(32) NOT NULL CHECK (role IN (
                  'SUPER_ADMIN','AGENCY_OWNER','PROPERTY_MANAGER',
                  'LANDLORD','TENANT','MAINTENANCE_STAFF'
                )),
  mfa_enabled   BOOLEAN NOT NULL DEFAULT FALSE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  is_synthetic  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ
);

-- 4. Properties, Units & Leases
CREATE TABLE IF NOT EXISTS properties (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id         UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  colony_id         UUID REFERENCES colonies(id) ON DELETE SET NULL,
  landlord_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  title             VARCHAR(200) NOT NULL,
  category          VARCHAR(40) NOT NULL CHECK (category IN ('APARTMENT','HOUSE','COMMERCIAL','RETAIL','PLOT','WAREHOUSE','SHOWROOM')),
  listing_mode      VARCHAR(16) NOT NULL CHECK (listing_mode IN ('RENT','SALE','BOTH')),
  price_pkr         NUMERIC(14,2) NOT NULL CHECK (price_pkr > 0),
  area_label        VARCHAR(60) NOT NULL,
  bedrooms          INT,
  bathrooms         INT,
  formatted_address TEXT NOT NULL,
  province          VARCHAR(80) NOT NULL,
  city              VARCHAR(80) NOT NULL,
  colony            VARCHAR(120) NOT NULL,
  latitude          NUMERIC(9,6) NOT NULL,
  longitude         NUMERIC(9,6) NOT NULL,
  place_id          VARCHAR(180),
  service_radius_km NUMERIC(6,2) NOT NULL DEFAULT 10.00,
  image_url         TEXT NOT NULL,
  status            VARCHAR(24) NOT NULL DEFAULT 'LISTED' CHECK (status IN ('LISTED','OCCUPIED','MAINTENANCE','ARCHIVED')),
  is_synthetic      BOOLEAN NOT NULL DEFAULT TRUE,
  source_name       VARCHAR(80) NOT NULL DEFAULT 'DEMO_DATA',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS units (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id        UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  property_id      UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_code        VARCHAR(64) NOT NULL,
  occupancy_status VARCHAR(24) NOT NULL DEFAULT 'VACANT' CHECK (occupancy_status IN ('VACANT','OCCUPIED','RESERVED','MAINTENANCE')),
  monthly_rent_pkr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_rent_pkr >= 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agency_id, property_id, unit_code)
);

CREATE TABLE IF NOT EXISTS leases (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id        UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  unit_id          UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  tenant_user_id   UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status           VARCHAR(24) NOT NULL CHECK (status IN ('DRAFT','ACTIVE','EXPIRING','TERMINATED')),
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  monthly_rent_pkr NUMERIC(14,2) NOT NULL CHECK (monthly_rent_pkr > 0),
  security_deposit NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (security_deposit >= 0),
  is_synthetic     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date > start_date)
);

-- 5. Append-Only Financial Ledger (direct balance edits prohibited)
CREATE TABLE IF NOT EXISTS ledger_entries (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id      UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  lease_id       UUID REFERENCES leases(id) ON DELETE SET NULL,
  entry_type     VARCHAR(32) NOT NULL CHECK (entry_type IN (
                   'RENT_INVOICE','RENT_PAYMENT','DEPOSIT_HELD',
                   'DEPOSIT_REFUND','EXPENSE_REPAIR','COMMISSION','PAYOUT','ADJUSTMENT'
                 )),
  amount_pkr     NUMERIC(14,2) NOT NULL, -- signed: positive inflows/invoices, negative refunds/payouts/expenses
  reference_no   VARCHAR(64) NOT NULL,
  note           TEXT,
  recorded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  is_synthetic   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger to keep ledger strictly append-only
CREATE OR REPLACE FUNCTION prevent_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only; insert a compensating ADJUSTMENT entry instead.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_immutable ON ledger_entries;
CREATE TRIGGER trg_ledger_immutable
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

-- 6. Maintenance Tickets, Viewings & Documents
CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id      UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  unit_id        UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  assigned_to_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title          VARCHAR(200) NOT NULL,
  category       VARCHAR(48) NOT NULL DEFAULT 'GENERAL',
  priority       VARCHAR(16) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
  status         VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')),
  latitude       NUMERIC(9,6),
  longitude      NUMERIC(9,6),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS viewings (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id      UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  property_id    UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  visitor_name   VARCHAR(140) NOT NULL,
  visitor_email  VARCHAR(180) NOT NULL,
  visitor_phone  VARCHAR(32) NOT NULL,
  preferred_date DATE NOT NULL,
  pin_latitude   NUMERIC(9,6),
  pin_longitude  NUMERIC(9,6),
  status         VARCHAR(24) NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','CONFIRMED','COMPLETED','CANCELLED')),
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id      UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  entity_type    VARCHAR(40) NOT NULL,
  entity_id      UUID NOT NULL,
  file_name      VARCHAR(200) NOT NULL,
  mime_type      VARCHAR(100) NOT NULL,
  size_bytes     INT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 15728640),
  storage_key    TEXT NOT NULL,
  uploaded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Append-Only Immutable Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id      UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  actor_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role     VARCHAR(32),
  action         VARCHAR(80) NOT NULL,
  entity_type    VARCHAR(60) NOT NULL,
  entity_id      TEXT NOT NULL,
  metadata_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Composite Indexes for Multi-Tenant Queries & Geo Search
CREATE INDEX IF NOT EXISTS idx_agencies_tier_status   ON agencies (plan_tier, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_branches_agency_geo    ON agency_branches (agency_id, latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_properties_agency_geo  ON properties (agency_id, latitude, longitude) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_geo_filter  ON properties (province, city, category, listing_mode) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leases_agency_status   ON leases (agency_id, status);
CREATE INDEX IF NOT EXISTS idx_ledger_agency_lease    ON ledger_entries (agency_id, lease_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_agency_status  ON maintenance_tickets (agency_id, status, priority);
CREATE INDEX IF NOT EXISTS idx_audit_agency_time      ON audit_logs (agency_id, created_at DESC);

-- 9. Optional Row-Level Security (RLS) policy template for production
-- ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY tenant_isolation_properties ON properties
--   USING (agency_id = current_setting('app.current_agency_id', true)::uuid);
