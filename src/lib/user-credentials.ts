/**
 * StayEg — User credential store (username + password) via activity_log ledger.
 *
 * This Supabase project does not allow schema changes (no SQL access, RLS on),
 * so the established project convention is to persist new entity types inside
 * the `activity_log` JSON ledger (same pattern as PHONE_OTP_POOL / EMAIL_OTP /
 * USER_VERIFICATION / PG_CLAIM).
 *
 * Rows:
 *   action      = 'USER_CREDENTIAL'
 *   entity_type = 'USER_CREDENTIAL'
 *   entity_id   = userId (users.id)
 *   details     = { username, usernameLower, email, passwordHash, createdAt, updatedAt, passwordChangedAt }
 *
 * Lookups are by entity_id (userId) or by scanning username/email indexes that
 * we keep small — the users table holds ≤ a few thousand rows and credential
 * rows are one per user.
 */

import { supabase } from '@/lib/supabase';

const ACTION = 'USER_CREDENTIAL';
const ENTITY_TYPE = 'USER_CREDENTIAL';

export interface StoredCredential {
  userId: string;
  username: string;
  usernameLower: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  passwordChangedAt?: string;
}

/* ─────────── username rules ─────────── */

export const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9._]{2,19}$/;

export function normalizeUsername(raw: string): string {
  return String(raw || '').trim();
}

export function validateUsername(raw: string): { ok: boolean; error?: string; normalized?: string } {
  const username = normalizeUsername(raw);
  if (!username) return { ok: false, error: 'User ID is required' };
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error:
        'User ID must be 3-20 characters, start with a letter, and use only letters, numbers, dots or underscores',
    };
  }
  return { ok: true, normalized: username };
}

/* ─────────── core row helpers ─────────── */

function parseRow(row: { id: string; details: string | null }): StoredCredential | null {
  try {
    const d = JSON.parse(row.details || '{}');
    if (!d.userId || !d.passwordHash) return null;
    return {
      userId: d.userId,
      username: d.username,
      usernameLower: (d.usernameLower || String(d.username).toLowerCase()),
      email: d.email || '',
      passwordHash: d.passwordHash,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      passwordChangedAt: d.passwordChangedAt,
    };
  } catch {
    return null;
  }
}

async function fetchRowByUserId(userId: string) {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,details')
    .eq('action', ACTION)
    .eq('entity_type', ENTITY_TYPE)
    .eq('entity_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) return null;
  return data?.[0] || null;
}

/** Scan credential rows and match by usernameLower (case-insensitive). */
async function findByUsername(usernameLower: string): Promise<StoredCredential | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,details')
    .eq('action', ACTION)
    .eq('entity_type', ENTITY_TYPE)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return null;
  for (const row of data) {
    const c = parseRow(row);
    if (c && c.usernameLower === usernameLower) return c;
  }
  return null;
}

async function findByEmail(emailLower: string): Promise<StoredCredential | null> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,details')
    .eq('action', ACTION)
    .eq('entity_type', ENTITY_TYPE)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return null;
  for (const row of data) {
    const c = parseRow(row);
    if (c && c.email.toLowerCase() === emailLower) return c;
  }
  return null;
}

/* ─────────── public API ─────────── */

/** Create the credential for a user. Fails if username is taken. */
export async function createCredential(opts: {
  userId: string;
  username: string;
  passwordHash: string;
  email: string;
}): Promise<{ ok: boolean; error?: string }> {
  const v = validateUsername(opts.username);
  if (!v.ok) return { ok: false, error: v.error };
  const usernameLower = v.normalized!.toLowerCase();

  const taken = await findByUsername(usernameLower);
  if (taken && taken.userId !== opts.userId) {
    return { ok: false, error: 'That User ID is already taken. Please choose another one.' };
  }

  const existing = await fetchRowByUserId(opts.userId);
  if (existing) {
    // Update in place (e.g. re-signup after half-completed flow)
    const prev = parseRow(existing);
    if (prev && prev.usernameLower !== usernameLower) {
      const clash = await findByUsername(usernameLower);
      if (clash && clash.userId !== opts.userId) {
        return { ok: false, error: 'That User ID is already taken. Please choose another one.' };
      }
    }
    const now = new Date().toISOString();
    const details = JSON.stringify({
      userId: opts.userId,
      username: v.normalized,
      usernameLower,
      email: opts.email,
      passwordHash: opts.passwordHash,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    });
    const { error } = await supabase
      .from('activity_log')
      .update({ details })
      .eq('id', existing.id);
    if (error) return { ok: false, error: 'Could not save credentials' };
    return { ok: true };
  }

  const now = new Date().toISOString();
  const { error } = await supabase.from('activity_log').insert({
    action: ACTION,
    entity_type: ENTITY_TYPE,
    entity_id: opts.userId,
    details: JSON.stringify({
      userId: opts.userId,
      username: v.normalized,
      usernameLower,
      email: opts.email,
      passwordHash: opts.passwordHash,
      createdAt: now,
      updatedAt: now,
    }),
  });
  if (error) return { ok: false, error: 'Could not save credentials' };
  return { ok: true };
}

/** Update the password for an existing credential. */
export async function updatePassword(
  userId: string,
  newPasswordHash: string
): Promise<{ ok: boolean; error?: string }> {
  const row = await fetchRowByUserId(userId);
  if (!row) return { ok: false, error: 'No credentials found for this account' };
  const c = parseRow(row);
  if (!c) return { ok: false, error: 'No credentials found for this account' };
  const now = new Date().toISOString();
  const details = JSON.stringify({
    ...c,
    passwordHash: newPasswordHash,
    updatedAt: now,
    passwordChangedAt: now,
  });
  const { error } = await supabase
    .from('activity_log')
    .update({ details })
    .eq('id', row.id);
  if (error) return { ok: false, error: 'Could not update password' };
  return { ok: true };
}

export async function getCredentialByUserId(userId: string): Promise<StoredCredential | null> {
  const row = await fetchRowByUserId(userId);
  return row ? parseRow(row) : null;
}

export async function getCredentialByUsername(username: string): Promise<StoredCredential | null> {
  return findByUsername(normalizeUsername(username).toLowerCase());
}

export async function getCredentialByEmail(email: string): Promise<StoredCredential | null> {
  return findByEmail(String(email || '').trim().toLowerCase());
}

/** Is this username free? (excludes the given user's own row) */
export async function isUsernameAvailable(
  username: string,
  exceptUserId?: string
): Promise<boolean> {
  const c = await findByUsername(normalizeUsername(username).toLowerCase());
  if (!c) return true;
  return exceptUserId ? c.userId === exceptUserId : false;
}

/** Resolve a login identifier (User ID or email) to a credential. */
export async function resolveCredential(
  identifier: string
): Promise<StoredCredential | null> {
  const id = String(identifier || '').trim();
  if (id.includes('@')) return findByEmail(id.toLowerCase());
  return findByUsername(id.toLowerCase());
}
