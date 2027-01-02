import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret } from '@/lib/api-auth';

/**
 * POST /api/setup/ensure-tables
 * 
 * Creates missing tables that may not exist yet (e.g., owner_settings).
 * Requires admin secret.
 */
export async function POST(request: NextRequest) {
  const authError = await requireAdminSecret(request);
  if (authError) return authError;

  const SUPABASE_PROJECT_REF = (() => {
    const raw = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      return parsed.hostname.endsWith('.supabase.co') ? parsed.hostname.split('.')[0] : '';
    } catch {
      return '';
    }
  })();

  const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD;
  if (!DB_PASSWORD || !SUPABASE_PROJECT_REF) {
    return NextResponse.json({
      success: false,
      error: 'Missing SUPABASE_DB_PASSWORD or NEXT_PUBLIC_SUPABASE_URL',
    }, { status: 500 });
  }

  const DB_HOST = `db.${SUPABASE_PROJECT_REF}.supabase.co`;
  const connStr = `postgresql://postgres:${encodeURIComponent(DB_PASSWORD)}@${DB_HOST}:5432/postgres`;

  let pool: any = null;
  const results: { table: string; status: string; error?: string }[] = [];

  try {
    // Force IPv4 — Supabase DB port is only accessible over IPv4
    try { (await import('dns')).setDefaultResultOrder('ipv4first'); } catch { /* ignore */ }

    const { Pool } = await import('pg');
    pool = new Pool({
      connectionString: connStr,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 15000,
      // Force IPv4 socket family to avoid IPv6 connection refused errors
      family: 4,
    });

    const client = await pool.connect();

    // Create owner_settings table
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.owner_settings (
          id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
          owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
          whatsapp_config JSONB DEFAULT '{}'::jsonb,
          profile_settings JSONB DEFAULT '{}'::jsonb,
          customize_config JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
        );
      `);
      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS owner_settings_owner_id_idx ON public.owner_settings(owner_id);
      `);
      
      // Check if RLS is enabled
      const rlsCheck = await client.query(`
        SELECT relrowsecurity FROM pg_class WHERE relname = 'owner_settings' AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
      `);
      if (rlsCheck.rows.length > 0 && !rlsCheck.rows[0].relrowsecurity) {
        await client.query(`ALTER TABLE public.owner_settings ENABLE ROW LEVEL SECURITY`);
      }

      results.push({ table: 'owner_settings', status: 'created' });
    } catch (err: any) {
      results.push({ table: 'owner_settings', status: 'error', error: err.message });
    }

    client.release();
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: err.message,
      results,
    }, { status: 500 });
  } finally {
    try { await pool?.end(); } catch { /* ignore */ }
  }

  const allOk = results.every(r => r.status === 'created');
  return NextResponse.json({
    success: allOk,
    message: allOk ? 'All tables ensured' : 'Some tables had issues',
    results,
  });
}

export async function GET() {
  return NextResponse.json({ error: 'Use POST with admin secret' }, { status: 405 });
}
