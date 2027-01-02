-- StayEg Supabase Production Hardening & Missing Tables Script
-- Paste the ENTIRE contents of this file into:
--   Supabase Dashboard -> Project rgkbkdxfekslaygvjngm -> SQL Editor -> Run
--
-- StayEg accesses Supabase exclusively from Next.js server API routes using the
-- server-side secret key (sb_secret_*), which bypasses Row Level Security (RLS).
-- Locking down all tables (including pg_directory_imports, which holds claim_code
-- and owner contact fields) blocks direct public key access while keeping every
-- StayEg page and API route working normally.

BEGIN;

-- 1. Enable RLS and drop public/anon policies on ALL existing StayEg tables
DO $$
DECLARE
  t TEXT;
  all_tables TEXT[] := ARRAY[
    'activity_log',
    'app_feature_feedbacks',
    'beds',
    'bookings',
    'cloud_media_uploads',
    'community_posts',
    'complaints',
    'guest_visitor_leads',
    'otp_verifications',
    'owner_activation_leads',
    'payments',
    'pg_directory_imports',
    'pg_interest_leads',
    'pg_owner_access_grants',
    'pg_owner_claims',
    'pg_realtime_changelog',
    'pg_visit_schedules',
    'pgs',
    'rooms',
    'supabase_auth_sessions',
    'tenant_active_stays',
    'tenant_gate_passes',
    'tenant_notes',
    'user_activity_telemetry',
    'user_auth_credentials',
    'user_kyc_verifications',
    'users',
    'vendors',
    'workers'
  ];
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY all_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      FOR pol IN
        SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
      END LOOP;
    END IF;
  END LOOP;
END $$;

-- 2. Revoke direct public access on all SQL views (server routes still work)
DO $$
DECLARE
  v TEXT;
  all_views TEXT[] := ARRAY['v_user_journey_360', 'v_pg_owner_dashboard', 'v_unified_pg_catalog'];
BEGIN
  FOREACH v IN ARRAY all_views LOOP
    IF EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = v) THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', v);
    END IF;
  END LOOP;
END $$;

-- 3. Provision the 5 optional missing tables (locked down with RLS by default)
CREATE TABLE IF NOT EXISTS public.owner_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id TEXT NOT NULL UNIQUE,
  whatsapp_config JSONB DEFAULT '{}'::jsonb,
  profile_settings JSONB DEFAULT '{}'::jsonb,
  customize_config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.owner_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'NEW',
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  description TEXT NOT NULL,
  contact_email TEXT,
  status TEXT DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'PERCENTAGE',
  discount_value NUMERIC NOT NULL DEFAULT 0,
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_discount NUMERIC,
  usage_limit INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  valid_from TIMESTAMPTZ DEFAULT now(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.coupon_usages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  booking_id TEXT,
  discount_amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (coupon_id, user_id)
);
ALTER TABLE public.coupon_usages ENABLE ROW LEVEL SECURITY;

-- 4. Optional: uncomment AFTER re-signing older public URLs in user_kyc_verifications
-- UPDATE storage.buckets SET public = false WHERE id = 'kyc-documents';

COMMIT;
