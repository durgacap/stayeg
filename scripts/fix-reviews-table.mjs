import pg from 'pg';
const PW = 'REDACTED_DB_PASSWORD';
const REF = 'rgkbkdxfekslaygvjngm';
const candidates = [
  `postgresql://postgres.${REF}:${PW}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
  `postgresql://postgres:${PW}@db.${REF}.supabase.co:5432/postgres`,
  `postgresql://postgres.${REF}:${PW}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`,
];
const SQL = `
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pg_id TEXT NOT NULL,
  user_id TEXT,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  cleanliness INTEGER NOT NULL DEFAULT 3 CHECK (cleanliness >= 1 AND cleanliness <= 5),
  safety INTEGER NOT NULL DEFAULT 3 CHECK (safety >= 1 AND safety <= 5),
  value_for_money INTEGER NOT NULL DEFAULT 3 CHECK (value_for_money >= 1 AND value_for_money <= 5),
  amenities INTEGER NOT NULL DEFAULT 3 CHECK (amenities >= 1 AND amenities <= 5),
  management INTEGER NOT NULL DEFAULT 3 CHECK (management >= 1 AND management <= 5),
  comment TEXT NOT NULL DEFAULT '',
  helpful_count INTEGER NOT NULL DEFAULT 0,
  is_flagged BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pg_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_pg_id ON reviews(pg_id);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON reviews(created_at DESC);
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read access" ON reviews;
CREATE POLICY "Public read access" ON reviews FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated insert" ON reviews;
CREATE POLICY "Authenticated insert" ON reviews FOR INSERT WITH CHECK (true);
CREATE OR REPLACE FUNCTION exec_sql(sql text) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER AS \$\$ DECLARE r JSONB; BEGIN EXECUTE sql INTO r; RETURN r; EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('error', SQLERRM); END \$\$;
REVOKE ALL ON FUNCTION exec_sql(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION exec_sql(text) TO service_role;
SELECT 'OK' AS status;
`;
for (const cs of candidates) {
  const host = cs.split('@')[1].split(':')[0];
  try {
    const c = new pg.Client({ connectionString: cs, connectionTimeoutMillis: 8000, ssl: { rejectUnauthorized: false } });
    await c.connect();
    console.log('CONNECTED via', host);
    const r = await c.query(SQL);
    console.log('DDL OK:', r[r.length-1].rows[0]);
    await c.end();
    process.exit(0);
  } catch (e) { console.log('FAIL', host, '-', e.message.slice(0, 90)); }
}
process.exit(1);
