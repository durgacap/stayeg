/**
 * StayEg / BizMeals Management Solution Pvt Ltd — Company HQ Ledger (server-only)
 * ================================================================================
 * HYBRID BACKEND:
 *   - Main StayEg app data remains in Supabase Postgres.
 *   - Company Operational System records (CRM, HR, projects, tasks, PG
 *     onboarding, marketing, payroll, vendors, ticket overlays) live in
 *     **FIREBASE FIRESTORE** (`hq_records`), accessed via Firestore REST API v1
 *     with the verified caller's Firebase ID token (`firestore.rules` enforced).
 *   - Falls back safely to Supabase `activity_log` only if no Firebase session
 *     token is attached AND Supabase is configured.
 */

import { supabase, isSupabaseReady } from '@/lib/supabase';
import {
  hasActiveFirebaseSession,
  currentFirebaseUid,
  fsListDocs,
  fsGetDoc,
  fsCreateDoc,
  fsUpdateDoc,
  fsDeleteDoc,
} from '@/lib/firebase/firestore-rest';

export type HqEntityType =
  | 'HQ_EMPLOYEE'
  | 'HQ_LEAD'
  | 'HQ_CLIENT'
  | 'HQ_PROJECT'
  | 'HQ_TASK'
  | 'HQ_ONBOARDING'
  | 'HQ_CAMPAIGN'
  | 'HQ_PAYROLL'
  | 'HQ_VENDOR'
  | 'HQ_TICKET_META';

export interface HqActor {
  id: string;
  name?: string | null;
}

export interface HqRecord {
  rowId: string;
  entityId: string;
  fields: Record<string, unknown>;
  createdAt: string;
}

const HQ_COLLECTION = 'hq_records';

function parseDetails(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

function sanitizeMap(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(fields)) {
    if (count >= 60) break;
    if (v === undefined) continue;
    if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = typeof v === 'string' ? v.slice(0, 2000) : v;
      count++;
    }
  }
  return out;
}

/** Insert a company record. Returns the record ID (`rowId`). */
export async function hqInsert(
  entityType: HqEntityType,
  entityId: string,
  actor: HqActor,
  fields: Record<string, unknown>
): Promise<string | null> {
  if (hasActiveFirebaseSession()) {
    try {
      const ownerId = currentFirebaseUid();
      if (!ownerId) return null;
      const rowId = crypto.randomUUID();
      const safeEntityId = /^[a-zA-Z0-9_\-]+$/.test(entityId) ? entityId.slice(0, 128) : crypto.randomUUID();
      await fsCreateDoc(
        HQ_COLLECTION,
        rowId,
        {
          entityType,
          entityId: safeEntityId,
          fields: sanitizeMap({
            ...fields,
            createdBy: actor.id,
            createdByName: String(actor.name || ''),
            createdAt: new Date().toISOString(),
          }),
          ownerId,
          createdBy: String(actor.id || ownerId).slice(0, 128),
          createdByName: String(actor.name || '').slice(0, 120),
        },
        ['createdAt', 'updatedAt']
      );
      return rowId;
    } catch (e) {
      console.error(`hqInsert(${entityType}) firestore failed:`, e instanceof Error ? e.message : e);
      return null;
    }
  }

  if (!isSupabaseReady()) return null;

  const details = {
    ...fields,
    createdBy: actor.id,
    createdByName: String(actor.name || ''),
    createdAt: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: actor.id,
      pg_id: null,
      action: entityType,
      entity_type: entityType,
      entity_id: entityId,
      details: JSON.stringify(details),
    })
    .select('id')
    .single();
  if (error) {
    console.error(`hqInsert(${entityType}) failed:`, error.message);
    return null;
  }
  return (data?.id as string) || null;
}

/** List company records of one type — shared workspace. */
export async function hqList(
  entityType: HqEntityType,
  opts: { limit?: number; oldestFirst?: boolean } = {}
): Promise<HqRecord[]> {
  if (hasActiveFirebaseSession()) {
    try {
      const docs = await fsListDocs<Record<string, unknown>>(HQ_COLLECTION, {
        pageSize: Math.min(opts.limit ?? 500, 500),
      });
      const records = docs
        .filter((d) => String(d.data.entityType || '') === entityType)
        .map((d) => ({
          rowId: d.id,
          entityId: String(d.data.entityId || ''),
          fields: parseDetails(d.data.fields),
          createdAt:
            d.data.createdAt instanceof Date
              ? d.data.createdAt.toISOString()
              : String(d.data.createdAt || d.createTime || ''),
        }));
      records.sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return opts.oldestFirst ? diff : -diff;
      });
      return records.slice(0, opts.limit ?? 500);
    } catch (e) {
      console.error(`hqList(${entityType}) firestore failed:`, e instanceof Error ? e.message : e);
      return [];
    }
  }

  if (!isSupabaseReady()) return [];

  const { data, error } = await supabase
    .from('activity_log')
    .select('id,entity_id,details,created_at')
    .eq('entity_type', entityType)
    .order('created_at', { ascending: opts.oldestFirst === true })
    .limit(opts.limit ?? 500);

  if (error) {
    console.error(`hqList(${entityType}) failed:`, error.message);
    return [];
  }
  return ((data as Record<string, unknown>[]) ?? []).map((r) => ({
    rowId: String(r.id),
    entityId: String(r.entity_id),
    fields: parseDetails(r.details),
    createdAt: String(r.created_at),
  }));
}

/** Merge a patch into one record's fields. */
export async function hqUpdate(
  rowId: string,
  patch: Record<string, unknown>
): Promise<boolean> {
  if (hasActiveFirebaseSession()) {
    try {
      const existing = await fsGetDoc<Record<string, unknown>>(`${HQ_COLLECTION}/${rowId}`);
      if (!existing) return false;
      const merged = sanitizeMap({
        ...parseDetails(existing.data.fields),
        ...patch,
        updatedAt: new Date().toISOString(),
      });
      await fsUpdateDoc(`${HQ_COLLECTION}/${rowId}`, { fields: merged }, ['updatedAt']);
      return true;
    } catch (e) {
      console.error(`hqUpdate(${rowId}) firestore failed:`, e instanceof Error ? e.message : e);
      return false;
    }
  }

  if (!isSupabaseReady()) return false;

  const { data, error: fetchErr } = await supabase
    .from('activity_log')
    .select('details')
    .eq('id', rowId)
    .single();
  if (fetchErr || !data) return false;
  const merged = { ...parseDetails(data.details), ...patch, updatedAt: new Date().toISOString() };
  const { error } = await supabase
    .from('activity_log')
    .update({ details: JSON.stringify(merged) })
    .eq('id', rowId);
  return !error;
}

/** Delete a company record. */
export async function hqDelete(rowId: string): Promise<boolean> {
  if (hasActiveFirebaseSession()) {
    try {
      return await fsDeleteDoc(`${HQ_COLLECTION}/${rowId}`);
    } catch (e) {
      console.error(`hqDelete(${rowId}) firestore failed:`, e instanceof Error ? e.message : e);
      return false;
    }
  }

  if (!isSupabaseReady()) return false;

  const { error } = await supabase
    .from('activity_log')
    .delete()
    .eq('id', rowId);
  return !error;
}

/** Resolve a single record by row id (null when missing). */
export async function hqGetRow(rowId: string): Promise<HqRecord | null> {
  if (hasActiveFirebaseSession()) {
    try {
      const d = await fsGetDoc<Record<string, unknown>>(`${HQ_COLLECTION}/${rowId}`);
      if (!d) return null;
      return {
        rowId: d.id,
        entityId: String(d.data.entityId || ''),
        fields: parseDetails(d.data.fields),
        createdAt:
          d.data.createdAt instanceof Date
            ? d.data.createdAt.toISOString()
            : String(d.data.createdAt || d.createTime || ''),
      };
    } catch {
      return null;
    }
  }

  if (!isSupabaseReady()) return null;

  const { data, error } = await supabase
    .from('activity_log')
    .select('id,entity_id,details,created_at')
    .eq('id', rowId)
    .single();
  if (error || !data) return null;
  return {
    rowId: String(data.id),
    entityId: String(data.entity_id),
    fields: parseDetails(data.details),
    createdAt: String(data.created_at),
  };
}
