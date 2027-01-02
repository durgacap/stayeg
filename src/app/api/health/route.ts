import { NextResponse } from 'next/server';
import { aiBrainStatus } from '@/lib/ai/llm';
import { FIREBASE_CONFIG, isFirebaseConfigured } from '@/lib/firebase/config';
import { isPlaceholderSupabaseUrl, isSupabaseReady } from '@/lib/supabase';

function classifySupabaseUrl(url: string): string {
  if (!url) return 'empty';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'invalid_url';
  }
  if (parsed.hostname === 'supabase.com') return 'dashboard_url';
  if (isPlaceholderSupabaseUrl(url)) return 'placeholder_host';
  if (parsed.hostname.endsWith('.supabase.co')) return 'valid_supabase_url';
  return 'custom_url';
}

export async function GET() {
  const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  let dbPing: { ok: boolean; pg_count?: number | null; error?: string } = { ok: false, error: 'not_ready' };
  if (isSupabaseReady()) {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { count, error } = await supabase.from('pgs').select('id', { count: 'exact', head: true });
      dbPing = error
        ? { ok: false, error: error.message.slice(0, 120) }
        : { ok: true, pg_count: count };
    } catch (e) {
      dbPing = { ok: false, error: (e instanceof Error ? e.message : String(e)).slice(0, 120) };
    }
  }
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.3.0',
    environment: process.env.NODE_ENV || 'development',
    ai_brain: aiBrainStatus(),
    backend_split: {
      main_app_database: 'supabase',
      supabase_ready: isSupabaseReady(),
      supabase_url_is_placeholder: isPlaceholderSupabaseUrl(sbUrl),
      supabase_url_state: classifySupabaseUrl(sbUrl),
      supabase_anon_key_present: Boolean(anonKey),
      supabase_anon_key_looks_valid: anonKey.startsWith('sb_publishable_') || anonKey.startsWith('eyJ'),
      supabase_service_key_present: Boolean(serviceKey),
      supabase_service_key_looks_valid: serviceKey.startsWith('sb_secret_') || serviceKey.startsWith('eyJ'),
      supabase_db_ping: dbPing,
      auth_provider: 'firebase',
      ai_agents_store: 'firebase_firestore',
      company_os_store: 'firebase_firestore',
    },
    firebase_env: {
      applet_config_ready: isFirebaseConfigured(),
      database_id_configured: Boolean(FIREBASE_CONFIG.firestoreDatabaseId),
      server_project_id_present: Boolean(process.env.FIREBASE_PROJECT_ID || FIREBASE_CONFIG.projectId),
      buildtime_api_key_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY || FIREBASE_CONFIG.apiKey),
      buildtime_auth_domain_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || FIREBASE_CONFIG.authDomain),
      buildtime_project_id_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || FIREBASE_CONFIG.projectId),
      buildtime_app_id_inlined: Boolean(process.env.NEXT_PUBLIC_FIREBASE_APP_ID || FIREBASE_CONFIG.appId),
    },
  });
}
