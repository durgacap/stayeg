/**
 * Supabase admin client using the service role key.
 *
 * SECURITY NOTE: This client bypasses Row-Level Security (RLS) policies.
 * Only use it for server-side operations that require elevated privileges
 * (e.g., admin operations, cross-user queries). Never expose this client
 * to the client side.
 *
 * RESILIENCE: the client is built lazily and re-reads env on every access.
 * If `.env` was truncated when the server started, this module no longer
 * throws at import time (which used to 500 every dependent route) — it
 * auto-heals as soon as env-guard restores the variables.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { isPlaceholderSupabaseUrl } from '@/lib/supabase';

let cached: SupabaseClient | null = null;
let cachedId = '';

function getAdmin(): SupabaseClient | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key || isPlaceholderSupabaseUrl(url)) {
    cached = null;
    cachedId = '';
    return null;
  }
  const id = `${url}|${key}`;
  if (cached && cachedId === id) return cached;
  cached = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  cachedId = id;
  return cached;
}

export const supabaseAdmin: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getAdmin();
    if (!client) {
      throw new Error(
        'supabaseAdmin: missing Supabase credentials (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). ' +
        'Auto-heals once .env is restored.'
      );
    }
    const value = (client as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
