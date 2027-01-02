import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Resilient Supabase clients (lazy + self-healing).
 *
 * WHY LAZY?
 * The sandbox periodically truncates `.env` (env-guard restores it). A server
 * process started during a truncation window used to snapshot a NULL client
 * forever — every API then failed with
 * "Cannot read properties of null (reading 'from')" (login, OTP, listings…).
 *
 * Clients are now built lazily on first use and rebuilt automatically once env
 * vars appear again, so a restored `.env` heals the running app with NO restart.
 */

const PLACEHOLDER_HOST_RE = /(?:^|\.)(?:your-project|your-supabase|example|placeholder)\.supabase\.co$/i;

export function isPlaceholderSupabaseUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return true;
    const host = parsed.hostname.toLowerCase();
    return (
      PLACEHOLDER_HOST_RE.test(host) ||
      host === 'your-project' ||
      host === 'supabase.com' ||
      host === 'www.supabase.com'
    );
  } catch {
    return true;
  }
}

export function isSupabaseNetworkError(error: unknown): boolean {
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String((error as { message?: unknown } | null)?.message || error || '');
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|UND_ERR_|AbortError|network|Supabase env missing|missing Supabase credentials/i.test(
    message
  );
}

function envConfig() {
  return {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim(),
    anonKey: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim(),
    serviceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  };
}

/** True when real (non-placeholder) Supabase env vars are currently present. */
export function isSupabaseReady(): boolean {
  const { url, anonKey } = envConfig();
  return !!(url && anonKey && !isPlaceholderSupabaseUrl(url));
}

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  return fetch(input, { ...init, signal: init?.signal ?? ctrl.signal }).finally(() =>
    clearTimeout(timer)
  );
}

function buildClient(url: string, key: string, opts: { persistSession: boolean }): SupabaseClient {
  return createClient(url, key, {
    global: {
      fetch: fetchWithTimeout,
    },
    auth: {
      autoRefreshToken: opts.persistSession,
      persistSession: opts.persistSession,
      detectSessionInUrl: opts.persistSession,
    },
    db: {
      schema: 'public',
    },
  });
}

/* ── Primary client (server: service key, browser: anon key) ── */
let cachedPrimary: SupabaseClient | null = null;
let cachedPrimaryId = '';

function getPrimary(): SupabaseClient | null {
  const { url, anonKey, serviceKey } = envConfig();
  if (!url || !anonKey || isPlaceholderSupabaseUrl(url)) {
    cachedPrimary = null;
    cachedPrimaryId = '';
    return null;
  }
  const isServer = typeof window === 'undefined';
  const key = isServer && serviceKey ? serviceKey : anonKey;
  const clientId = `${url}|${key}`;
  if (cachedPrimary && cachedPrimaryId === clientId) return cachedPrimary;
  cachedPrimary = buildClient(url, key, { persistSession: !isServer });
  cachedPrimaryId = clientId;
  return cachedPrimary;
}

/* ── Explicit admin client (service role, bypasses RLS) ── */
let cachedAdmin: SupabaseClient | null = null;
let cachedAdminId = '';

function getAdmin(): SupabaseClient | null {
  const { url, serviceKey } = envConfig();
  if (!url || !serviceKey || isPlaceholderSupabaseUrl(url)) {
    cachedAdmin = null;
    cachedAdminId = '';
    return null;
  }
  const clientId = `${url}|${serviceKey}`;
  if (cachedAdmin && cachedAdminId === clientId) return cachedAdmin;
  cachedAdmin = buildClient(url, serviceKey, { persistSession: false });
  cachedAdminId = clientId;
  return cachedAdmin;
}

function lazyClient(getter: () => SupabaseClient | null, label: string): SupabaseClient {
  return new Proxy({} as SupabaseClient, {
    get(_target, prop) {
      const client = getter();
      if (!client) {
        throw new Error(
          `${label}: Supabase env missing (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY). ` +
          'It will auto-heal once real credentials are configured — no restart needed.'
        );
      }
      const value = (client as unknown as Record<string | symbol, unknown>)[prop];
      return typeof value === 'function' ? value.bind(client) : value;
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
export const supabase = lazyClient(getPrimary, 'supabase');

// Admin client with service role (bypasses RLS) — kept for explicit "admin" call sites
export const supabaseAdmin = lazyClient(getAdmin, 'supabaseAdmin');

export default supabase;
