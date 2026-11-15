import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const isSupabaseReady = !!(supabaseUrl && supabaseAnonKey);

/**
 * Public/anon client.
 *
 * On the server this client is created with the anonymous (publishable) key
 * and is therefore subject to RLS. API routes should generally NOT use it for
 * privileged work — use `supabase` (service-scoped) instead.
 *
 * On the browser this is the only client (the service key is never exposed to
 * the client bundle because it is not a NEXT_PUBLIC variable).
 */
function createAnonClient(): SupabaseClient {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
    db: {
      schema: 'public',
    },
  });
}

/**
 * Primary server-side client.
 *
 * SECURITY MODEL
 * --------------
 * The Supabase project has RLS enabled and most tables (users, pg_directory_imports,
 * activity_log, ...) intentionally have NO anon policies — only the service key
 * can read/write them. Every API route in this codebase imports `supabase` from
 * this module and runs on the server, so when a service key is present we create
 * the client with it (bypassing RLS server-side only).
 *
 * The service key is NOT prefixed with NEXT_PUBLIC, so it can never be inlined
 * into a client bundle; in the browser we always fall back to the anon client.
 */
function createPrimaryClient(): SupabaseClient {
  const isServer = typeof window === 'undefined';
  if (isServer && serviceRoleKey) {
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      db: {
        schema: 'public',
      },
    });
  }
  return createAnonClient();
}

export const supabase = isSupabaseReady ? createPrimaryClient() : (null as unknown as ReturnType<typeof createClient>);

// Admin client with service role (bypasses RLS) — kept for explicit "admin" call sites
export const supabaseAdmin = isSupabaseReady && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      db: {
        schema: 'public',
      },
    })
  : (null as unknown as ReturnType<typeof createClient>);

export default supabase;
