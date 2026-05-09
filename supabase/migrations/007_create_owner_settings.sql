-- Migration: Create owner_settings table
-- Stores per-owner configuration (WhatsApp, profile, customization)

CREATE TABLE IF NOT EXISTS public.owner_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  whatsapp_config JSONB DEFAULT '{}'::jsonb,
  profile_settings JSONB DEFAULT '{}'::jsonb,
  customize_config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Unique constraint: one row per owner
CREATE UNIQUE INDEX IF NOT EXISTS owner_settings_owner_id_idx ON public.owner_settings(owner_id);

-- RLS: owners can only read/write their own settings
ALTER TABLE public.owner_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can view own settings" ON public.owner_settings
  FOR SELECT USING (owner_id = auth.uid());

CREATE POLICY "Owners can insert own settings" ON public.owner_settings
  FOR INSERT WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners can update own settings" ON public.owner_settings
  FOR UPDATE USING (owner_id = auth.uid());

-- Allow service role full access (for admin operations)
CREATE POLICY "Service role full access" ON public.owner_settings
  FOR ALL USING (true) WITH CHECK (true);
