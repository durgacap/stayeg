/**
 * StayEg — Directory Ledger (activity_log-backed entity store)
 * ============================================================
 * This Supabase project has RLS enabled and no direct SQL access, so new
 * dedicated tables cannot be created. `activity_log` is the project's
 * established generic, service-key writable ledger (used by the OTP pool and
 * verification flows). All NEW tenant-app entities are stored here:
 *
 *   entity_type = 'PG_DIRECTORY_REVIEW'  — tenant reviews for a directory PG
 *   entity_type = 'PG_INTEREST'          — tenant interest / visit / booking req
 *   entity_type = 'PG_CLAIM'             — PG owner claim submissions
 *   entity_type = 'APP_FEEDBACK'         — app feedback & suggestions
 *   entity_type = 'FEATURE_POLL'         — poll definitions (future updates)
 *   entity_type = 'POLL_RESPONSE'        — tenant poll responses
 *
 * Rows use owner_id = system admin user (NOT NULL constraint) and
 * entity_id = the relevant directory/listing/poll id. `details` holds the
 * JSON payload.
 *
 * Server-only. Import from API routes exclusively.
 */

import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';

export type LedgerEntityType =
  | 'PG_DIRECTORY_REVIEW'
  | 'PG_REVIEW'
  | 'PG_INTEREST'
  | 'PG_CLAIM'
  | 'APP_FEEDBACK'
  | 'FEATURE_POLL'
  | 'POLL_RESPONSE'
  | 'CONTACT_MESSAGE';

let cachedActorId: string | null = null;

/** Resolve a valid owner_id (NOT NULL FK) for ledger rows. */
export async function getLedgerActorId(): Promise<string> {
  if (cachedActorId) return cachedActorId;
  if (!isSupabaseReady()) return '00000000-0000-0000-0000-000000000000';
  const { data } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'ADMIN')
    .order('created_at', { ascending: true })
    .limit(1);
  const id = (data?.[0]?.id as string) || null;
  if (id) {
    cachedActorId = id;
    return id;
  }
  // Fallback: any user row
  const { data: anyUser } = await supabase.from('users').select('id').limit(1);
  const fallback = (anyUser?.[0]?.id as string) || '00000000-0000-0000-0000-000000000000';
  cachedActorId = fallback;
  return fallback;
}

export interface LedgerRow {
  id: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown> & { _rowId?: string };
  created_at: string;
}

/** Insert a ledger row. */
export async function ledgerInsert(
  entityType: LedgerEntityType,
  entityId: string,
  details: Record<string, unknown>
): Promise<{ id: string } | null> {
  if (!isSupabaseReady()) return null;
  const actorId = await getLedgerActorId();
  const { data, error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: actorId,
      pg_id: null,
      action: entityType,
      entity_type: entityType,
      entity_id: entityId,
      details: JSON.stringify(details),
    })
    .select('id')
    .single();
  if (error) {
    console.error(`ledgerInsert(${entityType}) failed:`, error.message);
    return null;
  }
  return { id: data?.id as string };
}

/** Fetch ledger rows for an entity type (optionally scoped to one entity). */
export async function ledgerFetch(
  entityType: LedgerEntityType,
  opts: { entityId?: string; userId?: string; limit?: number; newestFirst?: boolean } = {}
): Promise<LedgerRow[]> {
  if (!isSupabaseReady()) return [];
  let query = supabase
    .from('activity_log')
    .select('id,entity_type,entity_id,details,created_at')
    .eq('entity_type', entityType)
    .limit(opts.limit ?? 200);

  if (opts.entityId) query = query.eq('entity_id', opts.entityId);
  const { data, error } = await (opts.newestFirst === false
    ? query.order('created_at', { ascending: true })
    : query.order('created_at', { ascending: false }));

  if (error) {
    if (!isSupabaseNetworkError(error)) {
      console.error(`ledgerFetch(${entityType}) failed:`, error.message);
    }
    return [];
  }
  const rows = (data as { id: string; entity_type: string; entity_id: string; details: unknown; created_at: string }[]) ?? [];
  const parsed: LedgerRow[] = [];
  for (const r of rows) {
    let details: Record<string, unknown> = {};
    try {
      details = typeof r.details === 'string' ? JSON.parse(r.details) : (r.details as Record<string, unknown>) || {};
    } catch {
      details = {};
    }
    if (opts.userId && details.userId !== opts.userId) continue;
    parsed.push({ id: r.id, entity_type: r.entity_type, entity_id: r.entity_id, details, created_at: r.created_at });
  }
  return parsed;
}

/** Get one ledger row by its id (parsed details). */
export async function ledgerGetById(rowId: string): Promise<LedgerRow | null> {
  if (!isSupabaseReady()) return null;
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,entity_type,entity_id,details,created_at')
    .eq('id', rowId)
    .single();
  if (error || !data) return null;
  let details: Record<string, unknown> = {};
  try {
    details =
      typeof data.details === 'string'
        ? JSON.parse(data.details)
        : (data.details as Record<string, unknown>) || {};
  } catch {
    details = {};
  }
  return {
    id: data.id,
    entity_type: data.entity_type,
    entity_id: data.entity_id,
    details,
    created_at: data.created_at,
  };
}

/** Update the details JSON of a ledger row (merge). */
export async function ledgerUpdateDetails(rowId: string, patch: Record<string, unknown>): Promise<boolean> {
  if (!isSupabaseReady()) return false;
  const { data, error } = await supabase
    .from('activity_log')
    .select('details')
    .eq('id', rowId)
    .single();
  if (error || !data) return false;
  let current: Record<string, unknown> = {};
  try {
    current = typeof data.details === 'string' ? JSON.parse(data.details) : (data.details as Record<string, unknown>) || {};
  } catch {
    current = {};
  }
  const merged = { ...current, ...patch };
  const { error: updErr } = await supabase
    .from('activity_log')
    .update({ details: JSON.stringify(merged) })
    .eq('id', rowId);
  return !updErr;
}

/** Delete a ledger row (used for withdrawal of interest). */
export async function ledgerDelete(rowId: string): Promise<boolean> {
  if (!isSupabaseReady()) return false;
  const { error } = await supabase.from('activity_log').delete().eq('id', rowId);
  return !error;
}

// ============================================================================
// Directory reviews helpers
// ============================================================================

export interface DirectoryReview {
  id: string;
  directoryId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  body: string;
  helpfulCount: number;
  createdAt: string;
}

export async function fetchDirectoryReviews(directoryId: string, limit = 30): Promise<DirectoryReview[]> {
  const rows = await ledgerFetch('PG_DIRECTORY_REVIEW', { entityId: directoryId, limit });
  return rows.map((r) => ({
    id: r.id,
    directoryId: r.entity_id,
    userId: String(r.details.userId || ''),
    userName: String(r.details.userName || 'StayEg Member'),
    rating: Number(r.details.rating || 0),
    title: String(r.details.title || ''),
    body: String(r.details.body || ''),
    helpfulCount: Number(r.details.helpfulCount || 0),
    createdAt: r.created_at,
  }));
}

export async function countInterests(directoryIds: string[]): Promise<Record<string, number>> {
  if (directoryIds.length === 0) return {};
  const rows = await ledgerFetch('PG_INTEREST', { limit: 1000 });
  const counts: Record<string, number> = {};
  const set = new Set(directoryIds);
  for (const r of rows) {
    if (set.has(r.entity_id) && r.details.status !== 'WITHDRAWN') {
      counts[r.entity_id] = (counts[r.entity_id] || 0) + 1;
    }
  }
  return counts;
}

// ============================================================================
// Owner-claim status helpers
// ============================================================================

/**
 * Directory rows with a pending (SUBMITTED) owner claim are treated as
 * "verification requested" — the DB CHECK constraint on directory_status
 * only allows UNVERIFIED / VERIFIED / CLAIMED, so the in-progress state
 * lives in the ledger instead.
 */
export async function fetchListingsWithPendingClaims(directoryIds: string[]): Promise<Set<string>> {
  const pending = new Set<string>();
  if (directoryIds.length === 0 || !isSupabaseReady()) return pending;
  const { data, error } = await supabase
    .from('activity_log')
    .select('entity_id,details')
    .eq('entity_type', 'PG_CLAIM')
    .in('entity_id', directoryIds.slice(0, 60))
    .limit(200);
  if (error || !data) return pending;
  for (const r of data as { entity_id: string; details: unknown }[]) {
    let details: Record<string, unknown> = {};
    try {
      details = typeof r.details === 'string' ? JSON.parse(r.details) : (r.details as Record<string, unknown>) || {};
    } catch {
      details = {};
    }
    if (details.status === 'SUBMITTED') pending.add(r.entity_id);
  }
  return pending;
}
