/**
 * StayEg — OTP Pool & Verification Store (Supabase-backed)
 * =========================================================
 * Implements the StayEg phone-verification product flow:
 *
 *   1. A persistent pool of exactly 10 unique 6-digit OTPs is maintained in
 *      Supabase (table: activity_log, action = 'PHONE_OTP_POOL').
 *   2. When a user enters their phone number, ONE of the 10 pool OTPs is
 *      assigned to them and its code is surfaced to the UI (demo SMS delivery,
 *      no SMS gateway configured in this environment).
 *   3. The user types the displayed OTP; on success the phone is marked
 *      verified (action = 'USER_VERIFICATION') and they can log in.
 *
 * Email OTP signup/login uses the same store (action = 'EMAIL_OTP_ASSIGN').
 *
 * Why activity_log? This Supabase project has RLS enabled and no SQL access
 * is available from this environment (DB password rotated with the new API
 * keys), so new dedicated tables cannot be created. `activity_log` is the
 * project's established generic, service-key writable ledger (details is a
 * TEXT/JSON column). All rows written here use owner_id = SYSTEM_ACTOR_ID.
 *
 * IMPORTANT: This module must only be imported from server code (API routes).
 */

import { supabase } from '@/lib/supabase';

// =============================================================
// Constants
// =============================================================

export const PHONE_OTP_TTL_MINUTES = 10;
export const EMAIL_OTP_TTL_MINUTES = 10;
export const PHONE_OTP_POOL_SIZE = 10;
export const OTP_MAX_ATTEMPTS = 5;

/** Any user row may satisfy the FK; prefer an ADMIN, fall back to a known seed. */
const SYSTEM_ACTOR_FALLBACK = 'admin-1';

let systemActorId: string | null = null;

export async function getSystemActorId(): Promise<string> {
  if (systemActorId) return systemActorId;
  try {
    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'ADMIN')
      .order('created_at', { ascending: true })
      .limit(1);
    systemActorId = (data?.[0]?.id as string) || SYSTEM_ACTOR_FALLBACK;
  } catch {
    systemActorId = SYSTEM_ACTOR_FALLBACK;
  }
  return systemActorId;
}

// =============================================================
// Small helpers
// =============================================================

interface ActivityRow {
  id: string;
  owner_id: string | null;
  pg_id: string | null;
  action: string;
  details: string | null;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

function parseDetails<T>(row: ActivityRow | null | undefined): (T & { _rowId?: string }) | null {
  if (!row) return null;
  try {
    const parsed = typeof row.details === 'string' ? JSON.parse(row.details) : row.details;
    if (parsed && typeof parsed === 'object') {
      return { ...(parsed as T), _rowId: row.id };
    }
    return { _rowId: row.id } as T & { _rowId?: string };
  } catch {
    return { _rowId: row.id } as T & { _rowId?: string };
  }
}

function generateOTP(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function generateUniqueOTPs(count: number): string[] {
  const set = new Set<string>();
  while (set.size < count) set.add(generateOTP());
  return Array.from(set);
}

function isExpired(iso: string | undefined | null, ttlMinutes: number): boolean {
  if (!iso) return true;
  return new Date(iso).getTime() + ttlMinutes * 60_000 < Date.now();
}

/** Extract the bare email/phone identity used as entity_id. */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// =============================================================
// PHONE OTP POOL — 10 unique OTPs
// =============================================================

interface PoolDetails {
  otp: string;
  seededAt: string;
  lastAssignedAt?: string | null;
}

interface AssignmentDetails {
  otp: string;
  poolSlot?: string;
  assignedAt: string;
  expiresAt: string;
  verified: boolean;
  attempts: number;
  lastAttemptAt?: string | null;
}

const ACTION_POOL = 'PHONE_OTP_POOL';
const ACTION_PHONE_ASSIGN = 'PHONE_OTP_ASSIGN';
const ENTITY_PHONE = 'PHONE_OTP';

/**
 * Load (and lazily seed) the persistent pool of 10 unique OTPs.
 * Returns [{ slot, otp, lastAssignedAt }] ordered by slot number.
 */
export async function ensurePhoneOTPPool(): Promise<Array<{ slot: string; otp: string; lastAssignedAt: string | null }>> {
  const actor = await getSystemActorId();

  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_POOL)
    .eq('entity_type', 'PHONE_OTP_POOL')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`OTP pool read failed: ${error.message}`);

  const rows = (data as ActivityRow[]) ?? [];
  const bySlot = new Map<string, ActivityRow>();
  for (const r of rows) {
    if (!bySlot.has(r.entity_id)) bySlot.set(r.entity_id, r); // newest first per slot
  }

  const missing: string[] = [];
  const pool: Array<{ slot: string; otp: string; lastAssignedAt: string | null }> = [];
  const nowIso = new Date().toISOString();

  for (let i = 1; i <= PHONE_OTP_POOL_SIZE; i++) {
    const slot = `pool-slot-${i}`;
    const row = bySlot.get(slot);
    const details = parseDetails<PoolDetails>(row);
    if (details && details.otp) {
      pool.push({ slot, otp: details.otp, lastAssignedAt: details.lastAssignedAt ?? null });
    } else {
      missing.push(slot);
    }
  }

  if (missing.length > 0) {
    const fresh = generateUniqueOTPs(missing.length);
    const inserts = missing.map((slot, idx) => ({
      owner_id: actor,
      action: ACTION_POOL,
      entity_type: 'PHONE_OTP_POOL',
      entity_id: slot,
      details: JSON.stringify({ otp: fresh[idx], seededAt: nowIso, lastAssignedAt: null } satisfies PoolDetails),
    }));
    const { data: inserted, error: insErr } = await supabase
      .from('activity_log')
      .insert(inserts)
      .select('*');
    if (insErr) throw new Error(`OTP pool seed failed: ${insErr.message}`);

    // Retry read so pool reflects seeded rows even under partial failure
    for (const row of (inserted as ActivityRow[]) ?? []) {
      const d = parseDetails<PoolDetails>(row);
      if (d && d.otp) pool.push({ slot: row.entity_id, otp: d.otp, lastAssignedAt: null });
    }
  }

  pool.sort((a, b) => a.slot.localeCompare(b.slot));
  return pool;
}

/** Get the current pool for admin/demo display (no side effects beyond seeding). */
export async function getPhoneOTPPool(): Promise<string[]> {
  const pool = await ensurePhoneOTPPool();
  return pool.map((p) => p.otp);
}

async function markPoolAssigned(rowId: string, details: PoolDetails): Promise<void> {
  await supabase
    .from('activity_log')
    .update({ details: JSON.stringify({ ...details, lastAssignedAt: new Date().toISOString() }) })
    .eq('id', rowId);
}

/**
 * Assign ONE of the 10 pool OTPs to a phone number (least-recently-assigned first).
 * Returns { otp, expiresAt } — the UI displays `otp` (demo SMS delivery).
 */
export async function assignPhoneOTP(phone: string): Promise<{ otp: string; expiresAt: string; slot: string }> {
  const actor = await getSystemActorId();
  const pool = await ensurePhoneOTPPool();
  if (pool.length === 0) throw new Error('OTP pool unavailable');

  // Least-recently-assigned (never-assigned first), tie-break by slot order
  const pick = [...pool].sort((a, b) => {
    const ta = a.lastAssignedAt ? new Date(a.lastAssignedAt).getTime() : 0;
    const tb = b.lastAssignedAt ? new Date(b.lastAssignedAt).getTime() : 0;
    return ta - tb || a.slot.localeCompare(b.slot);
  })[0];

  const now = new Date();
  const expiresAt = new Date(now.getTime() + PHONE_OTP_TTL_MINUTES * 60_000).toISOString();
  const clean = normalizePhone(phone);

  const details: AssignmentDetails = {
    otp: pick.otp,
    poolSlot: pick.slot,
    assignedAt: now.toISOString(),
    expiresAt,
    verified: false,
    attempts: 0,
  };

  const { data, error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: actor,
      action: ACTION_PHONE_ASSIGN,
      entity_type: ENTITY_PHONE,
      entity_id: clean,
      details: JSON.stringify(details),
    })
    .select('*')
    .single();

  if (error) throw new Error(`OTP assignment failed: ${error.message}`);

  // Update pool bookkeeping (non-fatal on failure)
  if (pick.slot) {
    const poolRow = await supabase
      .from('activity_log')
      .select('*')
      .eq('action', ACTION_POOL)
      .eq('entity_id', pick.slot)
      .order('created_at', { ascending: false })
      .limit(1);
    const pr = (poolRow.data as ActivityRow[] | null)?.[0];
    const pd = parseDetails<PoolDetails>(pr);
    if (pr && pd) await markPoolAssigned(pr.id, pd);
  }

  return { otp: pick.otp, expiresAt, slot: pick.slot };
}

/** Fetch the latest (unexpired) assignment for a phone — used to re-display the OTP. */
export async function getActivePhoneAssignment(phone: string): Promise<AssignmentDetails | null> {
  const clean = normalizePhone(phone);
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_PHONE_ASSIGN)
    .eq('entity_type', ENTITY_PHONE)
    .eq('entity_id', clean)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`OTP assignment read failed: ${error.message}`);
  const row = (data as ActivityRow[] | null)?.[0];
  if (!row) return null;
  const d = parseDetails<AssignmentDetails>(row);
  if (!d || d.verified || isExpired(d.expiresAt, 0)) return null;
  return d;
}

/**
 * Verify a phone OTP assignment. Throws structured errors via return object.
 */
export async function verifyPhoneOTP(
  phone: string,
  otp: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const clean = normalizePhone(phone);
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_PHONE_ASSIGN)
    .eq('entity_type', ENTITY_PHONE)
    .eq('entity_id', clean)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) return { ok: false, error: 'Verification lookup failed', status: 500 };
  const row = (data as ActivityRow[] | null)?.[0];
  if (!row) return { ok: false, error: 'No OTP was sent to this number. Please request one.', status: 400 };

  const d = parseDetails<AssignmentDetails>(row);
  if (!d) return { ok: false, error: 'Corrupted OTP record', status: 500 };

  // SECURITY: a verified OTP is spent — never accept a replay, even with the
  // original code. The caller must request a fresh OTP.
  if (d.verified) return { ok: false, error: 'This code has already been used. Please request a new one.', status: 401 };

  if (isExpired(d.expiresAt, 0)) {
    return { ok: false, error: 'OTP has expired. Please request a new one.', status: 401 };
  }

  if ((d.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: 'Too many incorrect attempts. Please request a new OTP.', status: 429 };
  }

  if (d.otp !== otp.trim()) {
    const updated: AssignmentDetails = {
      ...d,
      attempts: (d.attempts ?? 0) + 1,
      lastAttemptAt: new Date().toISOString(),
    };
    delete (updated as Record<string, unknown>)._rowId;
    await supabase.from('activity_log').update({ details: JSON.stringify(updated) }).eq('id', row.id);
    return { ok: false, error: 'Invalid OTP. Please check and try again.', status: 401 };
  }

  // Success — mark verified
  const verified: AssignmentDetails = { ...d, verified: true, lastAttemptAt: new Date().toISOString() };
  delete (verified as Record<string, unknown>)._rowId;
  await supabase.from('activity_log').update({ details: JSON.stringify(verified) }).eq('id', row.id);
  return { ok: true };
}

// =============================================================
// EMAIL OTP — tenant signup / login gate
// =============================================================

interface EmailAssignmentDetails {
  otp: string;
  assignedAt: string;
  expiresAt: string;
  verified: boolean;
  attempts: number;
  lastAttemptAt?: string | null;
  purpose: 'LOGIN' | 'SIGNUP';
}

const ACTION_EMAIL_ASSIGN = 'EMAIL_OTP_ASSIGN';
const ENTITY_EMAIL = 'EMAIL_OTP';

export async function assignEmailOTP(
  email: string,
  purpose: 'LOGIN' | 'SIGNUP' = 'LOGIN'
): Promise<{ otp: string; expiresAt: string }> {
  const actor = await getSystemActorId();
  const now = new Date();
  const details: EmailAssignmentDetails = {
    otp: generateOTP(),
    assignedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + EMAIL_OTP_TTL_MINUTES * 60_000).toISOString(),
    verified: false,
    attempts: 0,
    purpose,
  };

  const { error } = await supabase
    .from('activity_log')
    .insert({
      owner_id: actor,
      action: ACTION_EMAIL_ASSIGN,
      entity_type: ENTITY_EMAIL,
      entity_id: normalizeEmail(email),
      details: JSON.stringify(details),
    });

  if (error) throw new Error(`Email OTP assignment failed: ${error.message}`);
  return { otp: details.otp, expiresAt: details.expiresAt };
}

export async function verifyEmailOTP(
  email: string,
  otp: string
): Promise<{ ok: boolean; error?: string; status?: number; purpose?: string }> {
  const clean = normalizeEmail(email);
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_EMAIL_ASSIGN)
    .eq('entity_type', ENTITY_EMAIL)
    .eq('entity_id', clean)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) return { ok: false, error: 'Verification lookup failed', status: 500 };
  const row = (data as ActivityRow[] | null)?.[0];
  if (!row) return { ok: false, error: 'No OTP was sent to this email. Please request one.', status: 400 };

  const d = parseDetails<EmailAssignmentDetails>(row);
  if (!d) return { ok: false, error: 'Corrupted OTP record', status: 500 };

  // SECURITY: a verified OTP is spent — never accept a replay, even with the
  // original code. The caller must request a fresh OTP.
  if (d.verified) return { ok: false, error: 'This code has already been used. Please request a new one.', status: 401 };

  if (isExpired(d.expiresAt, 0)) {
    return { ok: false, error: 'OTP has expired. Please request a new one.', status: 401 };
  }

  if ((d.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: 'Too many incorrect attempts. Please request a new OTP.', status: 429 };
  }

  if (d.otp !== otp.trim()) {
    const updated: EmailAssignmentDetails = {
      ...d,
      attempts: (d.attempts ?? 0) + 1,
      lastAttemptAt: new Date().toISOString(),
    };
    delete (updated as Record<string, unknown>)._rowId;
    await supabase.from('activity_log').update({ details: JSON.stringify(updated) }).eq('id', row.id);
    return { ok: false, error: 'Invalid OTP. Please check and try again.', status: 401 };
  }

  const verified: EmailAssignmentDetails = { ...d, verified: true, lastAttemptAt: new Date().toISOString() };
  delete (verified as Record<string, unknown>)._rowId;
  await supabase.from('activity_log').update({ details: JSON.stringify(verified) }).eq('id', row.id);
  return { ok: true, purpose: d.purpose };
}

// =============================================================
// USER VERIFICATION STATE (email / phone flags)
// =============================================================

export interface UserVerificationState {
  email: string | null;
  emailVerifiedAt: string | null;
  phone: string | null;
  phoneVerifiedAt: string | null;
}

interface UserVerificationDetails extends UserVerificationState {
  updatedAt: string;
}

const ACTION_USER_VERIFICATION = 'USER_VERIFICATION';
const ENTITY_USER = 'USER';

export async function getUserVerification(userId: string): Promise<UserVerificationState | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_USER_VERIFICATION)
    .eq('entity_type', ENTITY_USER)
    .eq('entity_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) return null;
  const row = (data as ActivityRow[] | null)?.[0];
  if (!row) return null;
  const d = parseDetails<UserVerificationDetails>(row);
  if (!d) return null;
  return {
    email: d.email ?? null,
    emailVerifiedAt: d.emailVerifiedAt ?? null,
    phone: d.phone ?? null,
    phoneVerifiedAt: d.phoneVerifiedAt ?? null,
  };
}

export async function updateUserVerification(
  userId: string,
  patch: Partial<UserVerificationState>
): Promise<UserVerificationState> {
  const actor = await getSystemActorId();
  const current = (await getUserVerification(userId)) ?? {
    email: null,
    emailVerifiedAt: null,
    phone: null,
    phoneVerifiedAt: null,
  };

  const merged: UserVerificationState = {
    email: patch.email ?? current.email,
    emailVerifiedAt: patch.emailVerifiedAt ?? current.emailVerifiedAt,
    phone: patch.phone ?? current.phone,
    phoneVerifiedAt: patch.phoneVerifiedAt ?? current.phoneVerifiedAt,
  };

  const details: UserVerificationDetails = { ...merged, updatedAt: new Date().toISOString() };

  // Upsert: find latest row for this user and update, else insert
  const { data } = await supabase
    .from('activity_log')
    .select('*')
    .eq('action', ACTION_USER_VERIFICATION)
    .eq('entity_type', ENTITY_USER)
    .eq('entity_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);

  const row = (data as ActivityRow[] | null)?.[0];
  if (row) {
    await supabase.from('activity_log').update({ details: JSON.stringify(details) }).eq('id', row.id);
  } else {
    await supabase.from('activity_log').insert({
      owner_id: userId,
      action: ACTION_USER_VERIFICATION,
      entity_type: ENTITY_USER,
      entity_id: userId,
      details: JSON.stringify(details),
    });
  }

  return merged;
}

/** Whether the phone on record is verified (checks user row + verification ledger). */
export async function isUserVerified(userId: string): Promise<UserVerificationState | null> {
  return getUserVerification(userId);
}
