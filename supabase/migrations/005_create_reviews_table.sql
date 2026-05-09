-- =============================================================
-- StayEg v1.2 — Reviews Table
-- =============================================================

CREATE TABLE IF NOT EXISTS reviews (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pg_id           UUID NOT NULL REFERENCES pgs(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating          INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment         TEXT NOT NULL DEFAULT '',
  cleanliness     INTEGER NOT NULL DEFAULT 3 CHECK (cleanliness >= 1 AND cleanliness <= 5),
  safety          INTEGER NOT NULL DEFAULT 3 CHECK (safety >= 1 AND safety <= 5),
  value_for_money INTEGER NOT NULL DEFAULT 3 CHECK (value_for_money >= 1 AND value_for_money <= 5),
  amenities       INTEGER NOT NULL DEFAULT 3 CHECK (amenities >= 1 AND amenities <= 5),
  management      INTEGER NOT NULL DEFAULT 3 CHECK (management >= 1 AND management <= 5),
  helpful_count   INTEGER NOT NULL DEFAULT 0,
  helpful_users   TEXT[] DEFAULT '{}',
  status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'HIDDEN', 'FLAGGED')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(pg_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_pg_id ON reviews(pg_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status);

ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Anon read reviews" ON reviews FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "Service role all reviews"
    ON reviews FOR ALL USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER tr_reviews_updated_at
    BEFORE UPDATE ON reviews FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================================
-- KYC fields on users table (add if not exists)
-- =============================================================

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED'
    CHECK (kyc_status IN ('NOT_STARTED', 'PENDING', 'VERIFIED', 'REJECTED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS aadhaar_number TEXT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_number TEXT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_rejection_reason TEXT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
