/**
 * StayEg — PG Owner Verification Requests (Supabase-backed)
 * =========================================================
 * Product flow: any PG owner whose property appears in the unverified public
 * directory (pg_directory_imports, 2400+ listings) can "connect with StayEg"
 * to get their PG verified. This module persists those requests in the
 * `activity_log` ledger (action = 'PG_VERIFICATION_REQUEST') and flips the
 * referenced directory row to directory_status = 'VERIFY_REQUESTED'.
 *
 * Server-only module.
 */

import { supabase } from '@/lib/supabase';
import { getSystemActorId } from '@/lib/otp-pool';

// =============================================================
// Types
// =============================================================

export type VerificationRequestStatus = 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED';

export interface VerificationRequest {
  id: string;
  requesterName: string;
  phone: string;
  email: string | null;
  pgName: string;
  pgDirectoryId: string | null;
  city: string | null;
  message: string | null;
  status: VerificationRequestStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

interface RequestDetails extends Omit<VerificationRequest, 'id'> {
  updatedAt: string;
}

interface ActivityRow {
  id: string;
  details: string | null;
  entity_id: string;
  created_at: string;
}

const ACTION = 'PG_VERIFICATION_REQUEST';
const ENTITY = 'VERIFICATION_REQUEST';

// =============================================================
// Helpers
// =============================================================

function parseRequest(row: ActivityRow): VerificationRequest | null {
  try {
    const d = typeof row.details === 'string' ? JSON.parse(row.details) : row.details;
    if (!d || typeof d !== 'object') return null;
    return {
      id: row.entity_id,
      requesterName: d.requesterName ?? '',
      phone: d.phone ?? '',
      email: d.email ?? null,
      pgName: d.pgName ?? '',
      pgDirectoryId: d.pgDirectoryId ?? null,
      city: d.city ?? null,
      message: d.message ?? null,
      status: (d.status as VerificationRequestStatus) ?? 'PENDING',
      adminNote: d.adminNote ?? null,
      createdAt: d.createdAt ?? row.created_at,
      updatedAt: d.updatedAt ?? row.created_at,
    };
  } catch {
    return null;
  }
}

// =============================================================
// CRUD
// =============================================================

export async function createVerificationRequest(data: {
  requesterName: string;
  phone: string;
  email?: string | null;
  pgName: string;
  pgDirectoryId?: string | null;
  city?: string | null;
  message?: string | null;
}): Promise<VerificationRequest> {
  const actor = await getSystemActorId();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  const details: RequestDetails = {
    requesterName: data.requesterName,
    phone: data.phone,
    email: data.email ?? null,
    pgName: data.pgName,
    pgDirectoryId: data.pgDirectoryId ?? null,
    city: data.city ?? null,
    message: data.message ?? null,
    status: 'PENDING',
    adminNote: null,
    createdAt: now,
    updatedAt: now,
  };

  const { error } = await supabase.from('activity_log').insert({
    owner_id: actor,
    action: ACTION,
    entity_type: ENTITY,
    entity_id: id,
    details: JSON.stringify(details),
  });

  if (error) throw new Error(`Failed to create verification request: ${error.message}`);

  // Flag the directory listing (best-effort; non-fatal)
  if (data.pgDirectoryId) {
    try {
      await supabase
        .from('pg_directory_imports')
        .update({ directory_status: 'VERIFY_REQUESTED', reviewed_at: null })
        .eq('id', data.pgDirectoryId)
        .eq('directory_status', 'UNVERIFIED');
    } catch {
      // ignore
    }
  }

  return {
    id,
    requesterName: details.requesterName,
    phone: details.phone,
    email: details.email,
    pgName: details.pgName,
    pgDirectoryId: details.pgDirectoryId,
    city: details.city,
    message: details.message,
    status: details.status,
    adminNote: details.adminNote,
    createdAt: details.createdAt,
    updatedAt: details.updatedAt,
  };
}

export async function listVerificationRequests(status?: VerificationRequestStatus): Promise<VerificationRequest[]> {
  let query = supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION)
    .eq('entity_type', ENTITY)
    .order('created_at', { ascending: false })
    .limit(200);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list verification requests: ${error.message}`);

  return ((data as ActivityRow[]) ?? [])
    .map(parseRequest)
    .filter((r): r is VerificationRequest => !!r && (!status || r.status === status));
}

export async function getVerificationRequestByPhoneOrEmail(phone: string, email?: string): Promise<VerificationRequest[]> {
  const all = await listVerificationRequests();
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  return all.filter((r) => {
    const rp = r.phone.replace(/\D/g, '').slice(-10);
    if (email && r.email && r.email.toLowerCase() === email.toLowerCase()) return true;
    return rp === cleanPhone;
  });
}

export async function updateVerificationRequestStatus(
  id: string,
  status: VerificationRequestStatus,
  adminNote?: string
): Promise<VerificationRequest | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION)
    .eq('entity_type', ENTITY)
    .eq('entity_id', id)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) throw new Error(`Failed to fetch verification request: ${error.message}`);
  const row = (data as ActivityRow[] | null)?.[0];
  const existing = row ? parseRequest(row) : null;
  if (!existing) return null;

  const details: RequestDetails = {
    requesterName: existing.requesterName,
    phone: existing.phone,
    email: existing.email,
    pgName: existing.pgName,
    pgDirectoryId: existing.pgDirectoryId,
    city: existing.city,
    message: existing.message,
    status,
    adminNote: adminNote ?? existing.adminNote,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };

  const { error: updErr } = await supabase
    .from('activity_log')
    .update({ details: JSON.stringify(details) })
    .eq('id', row.id);
  if (updErr) throw new Error(`Failed to update verification request: ${updErr.message}`);

  // If verified, flip the directory row to VERIFIED (best-effort)
  if (status === 'VERIFIED' && existing.pgDirectoryId) {
    try {
      await supabase
        .from('pg_directory_imports')
        .update({ directory_status: 'VERIFIED' })
        .eq('id', existing.pgDirectoryId);
    } catch {
      // ignore
    }
  }

  return { ...existing, status, adminNote: details.adminNote, updatedAt: details.updatedAt };
}
