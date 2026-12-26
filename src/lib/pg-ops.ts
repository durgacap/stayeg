/**
 * StayEg — PG Ops Ledger (server-only)
 * =====================================
 * The Supabase project has RLS enabled and no direct SQL (DDL) access, so new
 * dedicated tables cannot be created. Following the established
 * `directory-ledger.ts` pattern, all PG-owner day-to-day operations entities
 * are stored in the generic `activity_log` ledger:
 *
 *   entity_type = 'PG_OPS_SETTINGS'   — per-PG ops config (entity_id = pgId)
 *   entity_type = 'PG_MENU_ENTRY'     — weekly menu (entity_id = pgId)
 *   entity_type = 'PG_ANNOUNCEMENT'   — owner broadcasts (entity_id = pgId)
 *   entity_type = 'PG_INVENTORY_ITEM' — inventory items (entity_id = pgId)
 *   entity_type = 'PG_EXPENSE'        — daily expense diary (entity_id = pgId)
 *   entity_type = 'TENANT_RENT_CONFIG'— per-booking rent overrides (entity_id = bookingId)
 *
 * Unlike directory-ledger (system actor), these rows carry the REAL owner's
 * user id in `owner_id` so they can be scoped/audited per owner, and `pg_id`
 * is set for per-PG queries.
 */

import { supabase } from '@/lib/supabase';

export type OpsEntityType =
  | 'PG_OPS_SETTINGS'
  | 'PG_MENU_ENTRY'
  | 'PG_ANNOUNCEMENT'
  | 'PG_INVENTORY_ITEM'
  | 'PG_EXPENSE'
  | 'TENANT_RENT_CONFIG'
  | 'TENANT_FOLLOWUP'
  | 'OWNER_SETTINGS_PROFILE'
  | 'OWNER_SETTINGS_CUSTOMIZE'
  | 'USER_NOTIFICATION_PREF';

export interface OpsRow {
  id: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  createdAt: string;
}

function parseDetails(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

/** Insert an ops ledger row. Returns the created row id or null. */
export async function opsInsert(
  entityType: OpsEntityType,
  entityId: string,
  ownerId: string,
  pgId: string | null,
  details: Record<string, unknown>
): Promise<string | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: ownerId,
      pg_id: pgId,
      action: entityType,
      entity_type: entityType,
      entity_id: entityId,
      details: JSON.stringify(details),
    })
    .select('id')
    .single();
  if (error) {
    console.error(`opsInsert(${entityType}) failed:`, error.message);
    return null;
  }
  return (data?.id as string) || null;
}

/** List ops rows for an entity type, scoped by owner and optionally pg. */
export async function opsList(
  entityType: OpsEntityType,
  opts: { ownerId: string; pgId?: string; entityId?: string; limit?: number; newestFirst?: boolean } = { ownerId: '' }
): Promise<OpsRow[]> {
  let query = supabase
    .from('activity_log')
    .select('id,entity_type,entity_id,details,created_at')
    .eq('entity_type', entityType)
    .eq('owner_id', opts.ownerId)
    .limit(opts.limit ?? 500);

  if (opts.entityId) query = query.eq('entity_id', opts.entityId);
  if (opts.pgId) query = query.eq('pg_id', opts.pgId);

  const { data, error } = await (opts.newestFirst === false
    ? query.order('created_at', { ascending: true })
    : query.order('created_at', { ascending: false }));

  if (error) {
    console.error(`opsList(${entityType}) failed:`, error.message);
    return [];
  }
  return ((data as Record<string, unknown>[]) ?? []).map((r) => ({
    id: String(r.id),
    entity_type: String(r.entity_type),
    entity_id: String(r.entity_id),
    details: parseDetails(r.details),
    createdAt: String(r.created_at),
  }));
}

/**
 * List ops rows WITHOUT an owner filter (public/session reads, e.g. a tenant
 * viewing their PG's menu). Callers MUST scope by pgId/entityId themselves.
 */
export async function opsListScoped(
  entityType: OpsEntityType,
  opts: { pgId?: string; entityId?: string; limit?: number; newestFirst?: boolean } = {}
): Promise<OpsRow[]> {
  let query = supabase
    .from('activity_log')
    .select('id,entity_type,entity_id,details,created_at')
    .eq('entity_type', entityType)
    .limit(opts.limit ?? 500);

  if (opts.entityId) query = query.eq('entity_id', opts.entityId);
  if (opts.pgId) query = query.eq('pg_id', opts.pgId);

  const { data, error } = await (opts.newestFirst === false
    ? query.order('created_at', { ascending: true })
    : query.order('created_at', { ascending: false }));

  if (error) {
    console.error(`opsListScoped(${entityType}) failed:`, error.message);
    return [];
  }
  return ((data as Record<string, unknown>[]) ?? []).map((r) => ({
    id: String(r.id),
    entity_type: String(r.entity_type),
    entity_id: String(r.entity_id),
    details: parseDetails(r.details),
    createdAt: String(r.created_at),
  }));
}

/** Update details of an ops row (merge patch). */
export async function opsUpdateDetails(rowId: string, ownerId: string, patch: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('details')
    .eq('id', rowId)
    .eq('owner_id', ownerId)
    .single();
  if (error || !data) return false;
  const current = parseDetails(data.details);
  const merged = { ...current, ...patch };
  const { error: updErr } = await supabase
    .from('activity_log')
    .update({ details: JSON.stringify(merged) })
    .eq('id', rowId)
    .eq('owner_id', ownerId);
  return !updErr;
}

/** Replace details entirely (used for menu rewrites). */
export async function opsReplaceDetails(rowId: string, ownerId: string, details: Record<string, unknown>): Promise<boolean> {
  const { error } = await supabase
    .from('activity_log')
    .update({ details: JSON.stringify(details) })
    .eq('id', rowId)
    .eq('owner_id', ownerId);
  return !error;
}

/** Delete an ops row (owner-scoped). */
export async function opsDelete(rowId: string, ownerId: string): Promise<boolean> {
  const { error } = await supabase
    .from('activity_log')
    .delete()
    .eq('id', rowId)
    .eq('owner_id', ownerId);
  return !error;
}

// ────────────────────────────────────────────────────────────
// PG Ops Settings — one config row per PG
// ────────────────────────────────────────────────────────────

export interface PgOpsSettings {
  autoApprove: boolean;         // QR/onboarding join requests: auto-approve vs owner approval
  rentDueDay: number;           // default rent due day for this PG (1-28)
  reminderDaysBefore: number;   // send rent reminder N days before due day
  wifiName: string;
  wifiPassword: string;
  wifiNotes: string;            // e.g. "Router in ground floor office"
  houseRules: string;
  noticePeriodDays: number;     // tenant notice period
  checkInTime: string;
  checkOutTime: string;
  updatedAt: string;
}

export const DEFAULT_OPS_SETTINGS: Omit<PgOpsSettings, 'updatedAt'> = {
  autoApprove: true,
  rentDueDay: 5,
  reminderDaysBefore: 3,
  wifiName: '',
  wifiPassword: '',
  wifiNotes: '',
  houseRules: '',
  noticePeriodDays: 15,
  checkInTime: '10:00 AM',
  checkOutTime: '10:00 AM',
};

export async function getPgOpsSettings(pgId: string): Promise<PgOpsSettings> {
  const rows = await opsListScoped('PG_OPS_SETTINGS', { entityId: pgId, limit: 1, newestFirst: true });
  const stored = rows[0]?.details || {};
  return {
    autoApprove: stored.autoApprove !== false, // default: auto-approve ON (current product behavior)
    rentDueDay: Number(stored.rentDueDay) > 0 ? Number(stored.rentDueDay) : DEFAULT_OPS_SETTINGS.rentDueDay,
    reminderDaysBefore: Number(stored.reminderDaysBefore) >= 0 ? Number(stored.reminderDaysBefore) : DEFAULT_OPS_SETTINGS.reminderDaysBefore,
    wifiName: String(stored.wifiName || ''),
    wifiPassword: String(stored.wifiPassword || ''),
    wifiNotes: String(stored.wifiNotes || ''),
    houseRules: String(stored.houseRules || ''),
    noticePeriodDays: Number(stored.noticePeriodDays) > 0 ? Number(stored.noticePeriodDays) : DEFAULT_OPS_SETTINGS.noticePeriodDays,
    checkInTime: String(stored.checkInTime || DEFAULT_OPS_SETTINGS.checkInTime),
    checkOutTime: String(stored.checkOutTime || DEFAULT_OPS_SETTINGS.checkOutTime),
    updatedAt: String(stored.updatedAt || rows[0]?.createdAt || ''),
  };
}

/** Upsert (single-row semantics) per-PG ops settings. */
export async function upsertPgOpsSettings(pgId: string, ownerId: string, patch: Partial<PgOpsSettings>): Promise<PgOpsSettings> {
  const current = await getPgOpsSettings(pgId);
  const next: PgOpsSettings = { ...current, ...patch, updatedAt: new Date().toISOString() };
  const rows = await opsList('PG_OPS_SETTINGS', { ownerId, entityId: pgId, limit: 1, newestFirst: true });
  if (rows[0]) {
    await opsReplaceDetails(rows[0].id, ownerId, next as unknown as Record<string, unknown>);
  } else {
    await opsInsert('PG_OPS_SETTINGS', pgId, ownerId, pgId, next as unknown as Record<string, unknown>);
  }
  return next;
}
