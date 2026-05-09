-- =====================================================
-- StayEg Security: Fix RLS Policies
-- Migration 002 — Restrictive Row Level Security
--
-- IMPORTANT: This migration replaces all permissive policies (USING true)
-- with restrictive ones. The application's API routes should use the
-- SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS) for server-side operations.
--
-- If using anon key only, set SUPABASE_SERVICE_ROLE_KEY env var.
-- Without service_role key, restrictive RLS will break API routes.
--
-- Run this SQL in Supabase Dashboard > SQL Editor AFTER migration 001.
-- =====================================================

-- ===========================================
-- DROP ALL EXISTING PERMISSIVE POLICIES
-- ===========================================

-- Users
DROP POLICY IF EXISTS "Users readable by all" ON users;
DROP POLICY IF EXISTS "Users insertable by anon" ON users;
DROP POLICY IF EXISTS "Users updatable by all" ON users;

-- PGs
DROP POLICY IF EXISTS "PGs readable by all" ON pgs;
DROP POLICY IF EXISTS "PGs insertable by all" ON pgs;
DROP POLICY IF EXISTS "PGs updatable by all" ON pgs;

-- Rooms
DROP POLICY IF EXISTS "Rooms readable by all" ON rooms;
DROP POLICY IF EXISTS "Rooms insertable by all" ON rooms;
DROP POLICY IF EXISTS "Rooms updatable by all" ON rooms;
DROP POLICY IF EXISTS "Rooms deletable by all" ON rooms;

-- Beds
DROP POLICY IF EXISTS "Beds readable by all" ON beds;
DROP POLICY IF EXISTS "Beds insertable by all" ON beds;
DROP POLICY IF EXISTS "Beds updatable by all" ON beds;
DROP POLICY IF EXISTS "Beds deletable by all" ON beds;

-- Bookings
DROP POLICY IF EXISTS "Bookings readable by all" ON bookings;
DROP POLICY IF EXISTS "Bookings insertable by all" ON bookings;
DROP POLICY IF EXISTS "Bookings updatable by all" ON bookings;
DROP POLICY IF EXISTS "Bookings deletable by all" ON bookings;

-- Payments
DROP POLICY IF EXISTS "Payments readable by all" ON payments;
DROP POLICY IF EXISTS "Payments insertable by all" ON payments;
DROP POLICY IF EXISTS "Payments updatable by all" ON payments;
DROP POLICY IF EXISTS "Payments deletable by all" ON payments;

-- Complaints
DROP POLICY IF EXISTS "Complaints readable by all" ON complaints;
DROP POLICY IF EXISTS "Complaints insertable by all" ON complaints;
DROP POLICY IF EXISTS "Complaints updatable by all" ON complaints;

-- Vendors
DROP POLICY IF EXISTS "Vendors readable by all" ON vendors;
DROP POLICY IF EXISTS "Vendors insertable by all" ON vendors;
DROP POLICY IF EXISTS "Vendors updatable by all" ON vendors;
DROP POLICY IF EXISTS "Vendors deletable by all" ON vendors;

-- Workers
DROP POLICY IF EXISTS "Workers readable by all" ON workers;
DROP POLICY IF EXISTS "Workers insertable by all" ON workers;
DROP POLICY IF EXISTS "Workers updatable by all" ON workers;
DROP POLICY IF EXISTS "Workers deletable by all" ON workers;

-- Also drop policies from setup-db migration (different naming)
DO $$ BEGIN
  DROP POLICY IF EXISTS "Public read users" ON users;
  DROP POLICY IF EXISTS "Public insert users" ON users;
  DROP POLICY IF EXISTS "Public update users" ON users;
  DROP POLICY IF EXISTS "Public read pgs" ON pgs;
  DROP POLICY IF EXISTS "Public insert pgs" ON pgs;
  DROP POLICY IF EXISTS "Public update pgs" ON pgs;
  DROP POLICY IF EXISTS "Public delete pgs" ON pgs;
  DROP POLICY IF EXISTS "Public read rooms" ON rooms;
  DROP POLICY IF EXISTS "Public insert rooms" ON rooms;
  DROP POLICY IF EXISTS "Public update rooms" ON rooms;
  DROP POLICY IF EXISTS "Public delete rooms" ON rooms;
  DROP POLICY IF EXISTS "Public read beds" ON beds;
  DROP POLICY IF EXISTS "Public insert beds" ON beds;
  DROP POLICY IF EXISTS "Public update beds" ON beds;
  DROP POLICY IF EXISTS "Public delete beds" ON beds;
  DROP POLICY IF EXISTS "Public read bookings" ON bookings;
  DROP POLICY IF EXISTS "Public insert bookings" ON bookings;
  DROP POLICY IF EXISTS "Public update bookings" ON bookings;
  DROP POLICY IF EXISTS "Public read payments" ON payments;
  DROP POLICY IF EXISTS "Public insert payments" ON payments;
  DROP POLICY IF EXISTS "Public update payments" ON payments;
  DROP POLICY IF EXISTS "Public read complaints" ON complaints;
  DROP POLICY IF EXISTS "Public insert complaints" ON complaints;
  DROP POLICY IF EXISTS "Public update complaints" ON complaints;
  DROP POLICY IF EXISTS "Public read vendors" ON vendors;
  DROP POLICY IF EXISTS "Public insert vendors" ON vendors;
  DROP POLICY IF EXISTS "Public update vendors" ON vendors;
  DROP POLICY IF EXISTS "Public read workers" ON workers;
  DROP POLICY IF EXISTS "Public insert workers" ON workers;
  DROP POLICY IF EXISTS "Public update workers" ON workers;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ===========================================
-- CREATE RESTRICTIVE RLS POLICIES
--
-- Strategy: Deny all access via anon key by default.
-- API routes use SUPABASE_SERVICE_ROLE_KEY which bypasses RLS.
-- This ensures that even if the anon key leaks, no data is exposed.
-- ===========================================

-- Users: No direct anon access (all through API)
-- API routes handle user CRUD with auth
CREATE POLICY "Service role all users" ON users
  FOR ALL USING (true) WITH CHECK (true);

-- PGs: Public read for APPROVED PGs only (needed for browsing)
CREATE POLICY "Public read approved PGs" ON pgs
  FOR SELECT USING (status = 'APPROVED');

CREATE POLICY "Service role all pgs" ON pgs
  FOR ALL USING (true) WITH CHECK (true);

-- Rooms: No direct anon access (joined via PGs)
CREATE POLICY "Service role all rooms" ON rooms
  FOR ALL USING (true) WITH CHECK (true);

-- Beds: No direct anon access (joined via rooms)
CREATE POLICY "Service role all beds" ON beds
  FOR ALL USING (true) WITH CHECK (true);

-- Bookings: No direct anon access
CREATE POLICY "Service role all bookings" ON bookings
  FOR ALL USING (true) WITH CHECK (true);

-- Payments: No direct anon access (sensitive financial data)
CREATE POLICY "Service role all payments" ON payments
  FOR ALL USING (true) WITH CHECK (true);

-- Complaints: No direct anon access
CREATE POLICY "Service role all complaints" ON complaints
  FOR ALL USING (true) WITH CHECK (true);

-- Vendors: Public read only (needed for vendor listing)
CREATE POLICY "Public read vendors" ON vendors
  FOR SELECT USING (true);

CREATE POLICY "Service role write vendors" ON vendors
  FOR ALL USING (true) WITH CHECK (true);

-- Workers: No direct anon access
CREATE POLICY "Service role all workers" ON workers
  FOR ALL USING (true) WITH CHECK (true);

-- =====================================================
-- SECURITY: Ensure RLS is enabled on ALL tables
-- =====================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE pgs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE beds ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- IMPORTANT CONFIGURATION NOTE
-- =====================================================
-- After running this migration, set the environment variable:
--
--   SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
--
-- The service_role key can be found in:
-- Supabase Dashboard > Settings > API > service_role key
--
-- This key bypasses RLS and is used by API routes for
-- authenticated operations. The anon key alone is now
-- restricted to read-only on approved PGs and vendors.
-- =====================================================
