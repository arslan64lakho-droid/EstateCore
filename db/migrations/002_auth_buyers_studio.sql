-- EstateOS / EstateCore Upgrade Migration
-- File: db/migrations/002_auth_buyers_studio.sql
-- Adds normalized profiles, buyers, property_transactions (with acquisition attribution
-- and Google Maps metadata), active user_sessions, and strict PostgreSQL RLS policies.

-- 1. Profiles (extends users / auth.users for centralized RBAC & OAuth identity)
CREATE TABLE IF NOT EXISTS profiles (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  agency_id      UUID REFERENCES agencies(id) ON DELETE SET NULL,
  full_name      VARCHAR(140) NOT NULL,
  email          VARCHAR(180) UNIQUE NOT NULL,
  phone_masked   VARCHAR(32),
  cnic_masked    VARCHAR(24),
  role           VARCHAR(32) NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN (
                   'SUPER_ADMIN','AGENCY_OWNER','PROPERTY_MANAGER',
                   'LANDLORD','TENANT','MAINTENANCE_STAFF','CUSTOMER'
                 )),
  auth_provider  VARCHAR(24) NOT NULL DEFAULT 'PASSWORD' CHECK (auth_provider IN ('PASSWORD','GOOGLE')),
  google_sub     VARCHAR(128) UNIQUE,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Allow CUSTOMER role inside legacy users table as well
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'users' AND constraint_type = 'CHECK'
  ) THEN
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
  END IF;
  ALTER TABLE users
    ADD CONSTRAINT users_role_check CHECK (role IN (
      'SUPER_ADMIN','AGENCY_OWNER','PROPERTY_MANAGER',
      'LANDLORD','TENANT','MAINTENANCE_STAFF','CUSTOMER'
    ));
END $$;

-- 2. Extend properties with optional studio metadata
ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS currency        VARCHAR(8) NOT NULL DEFAULT 'PKR',
  ADD COLUMN IF NOT EXISTS description     TEXT,
  ADD COLUMN IF NOT EXISTS floor_level     VARCHAR(60),
  ADD COLUMN IF NOT EXISTS year_built      INT,
  ADD COLUMN IF NOT EXISTS furnishing      VARCHAR(24) DEFAULT 'SEMI_FURNISHED',
  ADD COLUMN IF NOT EXISTS parking_spaces  INT DEFAULT 2,
  ADD COLUMN IF NOT EXISTS updated_by_user UUID REFERENCES users(id) ON DELETE SET NULL;

-- 3. Dedicated Buyer Accounts (separate from generic browsing)
CREATE TABLE IF NOT EXISTS buyers (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  primary_agency_id UUID REFERENCES agencies(id) ON DELETE SET NULL,
  full_name         VARCHAR(140) NOT NULL,
  email             VARCHAR(180) NOT NULL,
  phone_masked      VARCHAR(32) NOT NULL,
  cnic_masked       VARCHAR(24),
  province          VARCHAR(80) NOT NULL DEFAULT 'Sindh',
  city              VARCHAR(80) NOT NULL DEFAULT 'Karachi',
  kyc_status        VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (kyc_status IN ('PENDING','VERIFIED','FLAGGED','REJECTED')),
  total_spent_pkr   NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (total_spent_pkr >= 0),
  source_platform   VARCHAR(24) NOT NULL DEFAULT 'WEB' CHECK (source_platform IN (
                      'WEB','TIKTOK','YOUTUBE','FACEBOOK','INSTAGRAM','GOOGLE','DIRECT','CAMPAIGN','REFERRAL'
                    )),
  verified_by_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Immutable Property Purchase / Reservation Ledger with Attribution & Maps Metadata
CREATE TABLE IF NOT EXISTS property_transactions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id         UUID NOT NULL REFERENCES buyers(id) ON DELETE RESTRICT,
  property_id      TEXT NOT NULL,
  property_title   VARCHAR(200) NOT NULL,
  agency_id        UUID NOT NULL REFERENCES agencies(id) ON DELETE RESTRICT,
  agent_user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  agent_name       VARCHAR(140),
  deal_type        VARCHAR(20) NOT NULL DEFAULT 'RESERVATION' CHECK (deal_type IN ('PURCHASE','RESERVATION')),
  price_pkr        NUMERIC(16,2) NOT NULL CHECK (price_pkr > 0),
  currency         VARCHAR(8) NOT NULL DEFAULT 'PKR',
  payment_status   VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN (
                     'PENDING','DEPOSIT_PAID','PARTIAL','PAID','REFUNDED','CANCELLED'
                   )),
  ownership_status VARCHAR(24) NOT NULL DEFAULT 'INITIATED' CHECK (ownership_status IN (
                     'INITIATED','UNDER_VERIFICATION','RESERVED','OWNED','TRANSFERRED','CANCELLED'
                   )),
  reference_no     VARCHAR(64) UNIQUE NOT NULL,
  documents_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Acquisition attribution & location intelligence
  source_platform  VARCHAR(24) NOT NULL DEFAULT 'WEB' CHECK (source_platform IN (
                     'WEB','TIKTOK','YOUTUBE','FACEBOOK','INSTAGRAM','GOOGLE','DIRECT','CAMPAIGN','REFERRAL'
                   )),
  campaign_tag     VARCHAR(120),
  origin_region    VARCHAR(140),
  ip_masked        VARCHAR(64),
  country_code     VARCHAR(8),
  maps_place_id    VARCHAR(180),
  lat              NUMERIC(9,6),
  lng              NUMERIC(9,6),
  formatted_addr   TEXT,
  -- Governance & verification lineage
  status_history   JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_by_name VARCHAR(140),
  verified_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent hard deletion of financial/ownership transactions
CREATE OR REPLACE FUNCTION prevent_transaction_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'property_transactions records are immutable and cannot be deleted; mark CANCELLED/REFUNDED instead.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_property_tx_no_delete ON property_transactions;
CREATE TRIGGER trg_property_tx_no_delete
BEFORE DELETE ON property_transactions
FOR EACH ROW EXECUTE FUNCTION prevent_transaction_delete();

-- Prevent tampering with audit logs
CREATE OR REPLACE FUNCTION prevent_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is strictly append-only.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_logs;
CREATE TRIGGER trg_audit_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- 5. Active Server-Side Sessions (supports instant Super Admin revocation)
CREATE TABLE IF NOT EXISTS user_sessions (
  jti         UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        VARCHAR(32) NOT NULL,
  agency_id   UUID REFERENCES agencies(id) ON DELETE SET NULL,
  user_agent  TEXT,
  ip_masked   VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  revoked_by  UUID REFERENCES users(id) ON DELETE SET NULL
);

-- 6. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role_agency         ON profiles (role, agency_id);
CREATE INDEX IF NOT EXISTS idx_buyers_user_agency           ON buyers (user_id, primary_agency_id);
CREATE INDEX IF NOT EXISTS idx_buyers_city_source           ON buyers (city, source_platform);
CREATE INDEX IF NOT EXISTS idx_tx_buyer_time                ON property_transactions (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_agency_status             ON property_transactions (agency_id, payment_status, ownership_status);
CREATE INDEX IF NOT EXISTS idx_tx_source_region             ON property_transactions (source_platform, origin_region);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active         ON user_sessions (user_id) WHERE revoked_at IS NULL;

-- 7. Strict Row-Level Security (RLS) Policies
-- Runtime sets per-request session settings inside a transaction:
--   SET LOCAL app.current_user_id   = '<uuid>';
--   SET LOCAL app.current_role      = '<role>';
--   SET LOCAL app.current_agency_id = '<uuid>';

ALTER TABLE profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE agencies              ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties            ENABLE ROW LEVEL SECURITY;
ALTER TABLE buyers                ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions         ENABLE ROW LEVEL SECURITY;

-- Profiles: self read, agency owner sees agency staff, super admin sees all
DROP POLICY IF EXISTS profiles_isolation ON profiles;
CREATE POLICY profiles_isolation ON profiles
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

-- Agencies: authenticated read for active agencies, mutations restricted to super admin
DROP POLICY IF EXISTS agencies_read_auth ON agencies;
CREATE POLICY agencies_read_auth ON agencies FOR SELECT
  USING (
    NULLIF(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND (
      status = 'ACTIVE'
      OR current_setting('app.current_role', true) = 'SUPER_ADMIN'
      OR id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS agencies_admin_write ON agencies;
CREATE POLICY agencies_admin_write ON agencies FOR ALL
  USING (current_setting('app.current_role', true) = 'SUPER_ADMIN')
  WITH CHECK (current_setting('app.current_role', true) = 'SUPER_ADMIN');

-- Properties: authenticated users read listed properties; writes scoped to agency or super admin
DROP POLICY IF EXISTS properties_read_auth ON properties;
CREATE POLICY properties_read_auth ON properties FOR SELECT
  USING (
    NULLIF(current_setting('app.current_user_id', true), '') IS NOT NULL
    AND deleted_at IS NULL
    AND (
      status IN ('LISTED','OCCUPIED')
      OR current_setting('app.current_role', true) = 'SUPER_ADMIN'
      OR agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS properties_write_scoped ON properties;
CREATE POLICY properties_write_scoped ON properties FOR ALL
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  )
  WITH CHECK (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

-- Buyers: buyers see ONLY themselves; agency owners/managers see buyers tied to their agency
DROP POLICY IF EXISTS buyers_isolation ON buyers;
CREATE POLICY buyers_isolation ON buyers FOR SELECT
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND primary_agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

-- Property Transactions: buyers see ONLY their deals; agencies see ONLY their agency deals; super admin sees all
DROP POLICY IF EXISTS tx_select_isolation ON property_transactions;
CREATE POLICY tx_select_isolation ON property_transactions FOR SELECT
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR buyer_id IN (
      SELECT id FROM buyers
      WHERE user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

DROP POLICY IF EXISTS tx_update_admin_only ON property_transactions;
CREATE POLICY tx_update_admin_only ON property_transactions FOR UPDATE
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR (
      current_setting('app.current_role', true) = 'AGENCY_OWNER'
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

-- Audit Logs: read restricted to Super Admin / Agency Owner / Property Manager
DROP POLICY IF EXISTS audit_read_scoped ON audit_logs;
CREATE POLICY audit_read_scoped ON audit_logs FOR SELECT
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR (
      current_setting('app.current_role', true) IN ('AGENCY_OWNER','PROPERTY_MANAGER')
      AND agency_id = NULLIF(current_setting('app.current_agency_id', true), '')::uuid
    )
  );

-- Sessions: own session read or Super Admin governance
DROP POLICY IF EXISTS sessions_isolation ON user_sessions;
CREATE POLICY sessions_isolation ON user_sessions
  USING (
    current_setting('app.current_role', true) = 'SUPER_ADMIN'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );
