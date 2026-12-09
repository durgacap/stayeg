/**
 * StayEg / BizMeals Management Solution Pvt Ltd — Company HQ Ledger (server-only)
 * ================================================================================
 * The internal company-management system (CRM, HR, projects, tasks, PG
 * onboarding, marketing, payroll, vendors, ticket overlays) stores its records
 * in the generic `activity_log` ledger — the same pattern established by
 * `pg-ops.ts` and `directory-ledger.ts` (the Supabase project has RLS + no DDL
 * access, so dedicated tables cannot be created).
 *
 *   entity_type = 'HQ_EMPLOYEE'    — staff directory row (entity_id = record UUID)
 *   entity_type = 'HQ_LEAD'        — CRM lead / PG-owner enquiry
 *   entity_type = 'HQ_CLIENT'      — BizMeals client account
 *   entity_type = 'HQ_PROJECT'     — software / BPO / marketing project
 *   entity_type = 'HQ_TASK'        — task inside a project
 *   entity_type = 'HQ_ONBOARDING'  — PG owner onboarding pipeline row
 *   entity_type = 'HQ_CAMPAIGN'    — marketing campaign / social / WhatsApp
 *   entity_type = 'HQ_PAYROLL'     — monthly payroll entry
 *   entity_type = 'HQ_VENDOR'      — company vendor
 *   entity_type = 'HQ_TICKET_META' — HQ overlay (assignee/note) on a complaints row
 *
 * Company data is SHARED: reads are scoped by entity_type only — no owner
 * filter — so every ADMIN/STAFF member sees the same company workspace.
 * The acting user's id is recorded in `owner_id` purely for audit.
 */

import { supabase } from '@/lib/supabase';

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

function parseDetails(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

/** Insert a company record. Returns the ledger row id (used as rowId). */
export async function hqInsert(
  entityType: HqEntityType,
  entityId: string,
  actor: HqActor,
  fields: Record<string, unknown>
): Promise<string | null> {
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

/** List company records of one type — shared workspace, no owner filter. */
export async function hqList(
  entityType: HqEntityType,
  opts: { limit?: number; oldestFirst?: boolean } = {}
): Promise<HqRecord[]> {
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

/** Merge a patch into one record's details (role is enforced at the API). */
export async function hqUpdate(
  rowId: string,
  patch: Record<string, unknown>
): Promise<boolean> {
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
  const { error } = await supabase
    .from('activity_log')
    .delete()
    .eq('id', rowId);
  return !error;
}

/** Resolve a single record by ledger row id (null when missing). */
export async function hqGetRow(rowId: string): Promise<HqRecord | null> {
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
