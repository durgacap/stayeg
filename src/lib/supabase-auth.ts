/**
 * StayEg — Supabase Auth bridge (SERVER ONLY)
 * ============================================
 * Real email verification + real password authentication built on Supabase
 * Auth (GoTrue). Uses raw REST calls so no extra client is needed and the
 * service-role key never leaves the server.
 *
 * Capabilities:
 *  - sendAuthEmail()        — real OTP / magic-link email to the user's inbox
 *  - verifyAuthOTP()        — verify a 6-digit email OTP (type: email)
 *  - sendRecoveryEmail()    — real password-reset email
 *  - verifyRecoveryOTP()    — verify a recovery OTP / token
 *  - setAuthPassword()      — create-or-update the Supabase auth account password
 *  - signInWithPassword()   — REAL password check against Supabase Auth
 *  - changeAuthPassword()   — set a new password for an existing auth user
 *  - findAuthUserByEmail()  — look up a GoTrue user by email
 *  - deleteAuthUser()       — admin cleanup
 *
 * NOTE: This module must only be imported from server code (API routes).
 */

/**
 * Read env LAZILY on every call — heals automatically if `.env` is restored
 * after the server started (sandbox truncation), instead of snapshotting
 * empty strings at module load and failing every request forever.
 */
function envNow() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

function assertConfigured(): void {
  if (!envNow().url || !envNow().anon) {
    throw new Error('Supabase is not configured (missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)');
  }
}

interface AuthError {
  ok: false;
  code: string;
  message: string;
  status: number;
}
interface AuthSuccess<T> {
  ok: true;
  data: T;
}
type AuthResult<T> = AuthSuccess<T> | AuthError;

function err(code: string, message: string, status: number): AuthError {
  return { ok: false, code, message, status };
}

// ---------------------------------------------------------------------------
// Low-level request helper
// ---------------------------------------------------------------------------

async function authFetch(
  path: string,
  init: RequestInit & { key?: string; expectOkBody?: boolean } = {}
): Promise<{ status: number; body: Record<string, unknown> | null }> {
  assertConfigured();
  const key = init.key || envNow().anon;
  const { key: _k, ...rest } = init;
  const res = await fetch(`${envNow().url}/auth/v1${path}`, {
    ...rest,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(rest.headers || {}),
    },
    cache: 'no-store',
  });

  let body: Record<string, unknown> | null = null;
  const text = await res.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}

function goTrueError(res: { status: number; body: Record<string, unknown> | null }): AuthError {
  const b = res.body || {};
  const msg = String(b.msg || b.message || b.error_description || b.error || 'Authentication request failed');
  const code = String(b.error_code || b.code || res.status);
  return err(code, msg, res.status);
}

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

export interface SendEmailResult {
  sent: boolean;
  kind: 'otp' | 'recovery';
}

/**
 * Send a REAL verification email to the user's inbox via Supabase Auth.
 * `createUser` allows brand-new email addresses (OTP sign-up flow).
 */
export async function sendAuthEmail(
  email: string,
  kind: 'otp' | 'recovery' = 'otp'
): Promise<AuthResult<SendEmailResult>> {
  try {
    if (kind === 'recovery') {
      const res = await authFetch('/recover', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      // GoTrue returns 200 even for unknown emails (anti-enumeration)
      if (res.status === 200) return { ok: true, data: { sent: true, kind } };
      return goTrueError(res);
    }

    const res = await authFetch('/otp', {
      method: 'POST',
      body: JSON.stringify({ email, create_user: true }),
    });
    if (res.status === 200) return { ok: true, data: { sent: true, kind } };
    return goTrueError(res);
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'Email send failed', 500);
  }
}

/** Verify a 6-digit email OTP against Supabase Auth (real verification). */
export async function verifyAuthOTP(
  email: string,
  token: string
): Promise<AuthResult<{ email: string }>> {
  try {
    const res = await authFetch('/verify', {
      method: 'POST',
      body: JSON.stringify({ email, token, type: 'email' }),
    });
    if (res.status === 200) return { ok: true, data: { email } };
    return goTrueError(res);
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'OTP verification failed', 500);
  }
}

/**
 * Verify a recovery OTP (sent by the password-reset email).
 * type=recovery accepts the 6-digit token from the reset email.
 */
export async function verifyRecoveryOTP(
  email: string,
  token: string
): Promise<AuthResult<{ email: string }>> {
  try {
    const res = await authFetch('/verify', {
      method: 'POST',
      body: JSON.stringify({ email, token, type: 'recovery' }),
    });
    if (res.status === 200) return { ok: true, data: { email } };
    return goTrueError(res);
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'Recovery verification failed', 500);
  }
}

/** Look up a GoTrue (auth) user by email using the service key. */
export async function findAuthUserByEmail(
  email: string
): Promise<{ id: string; email: string; email_confirmed: boolean; hasPassword: boolean } | null> {
  if (!envNow().service) return null;
  try {
    // Paginate (small projects only — StayEg auth users are few)
    for (let page = 1; page <= 5; page++) {
      const res = await authFetch(`/admin/users?per_page=200&page=${page}`, { key: envNow().service });
      if (res.status !== 200) return null;
      const users = (res.body?.users as Array<Record<string, unknown>>) || [];
      for (const u of users) {
        if (String(u.email || '').toLowerCase() === email.toLowerCase()) {
          return {
            id: String(u.id),
            email: String(u.email),
            email_confirmed: !!u.email_confirmed_at || !!u.confirmed_at,
            // `encrypted_password` is empty string for OTP-created accounts
            hasPassword: typeof u.encrypted_password === 'string' && u.encrypted_password.length > 0,
          };
        }
      }
      if (users.length < 200) break;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Create-or-update the Supabase auth account password for an email.
 * Creates the auth account when missing (email confirmed — the address was
 * verified through the OTP gate beforehand).
 *
 * CRITICAL (write-verify-retry): some Supabase create calls silently produce
 * an account WITHOUT a usable password (observed in production — signup
 * claimed success but grant_type=password always failed). We therefore
 * VERIFY the password with a real sign-in right after writing it, and retry
 * via the admin PUT path before giving up.
 */
export async function setAuthPassword(
  email: string,
  password: string
): Promise<AuthResult<{ authUserId: string; created: boolean; verified: boolean }>> {
  try {
    if (!envNow().service) return err('NO_SERVICE_KEY', 'Password service unavailable', 500);

    // 1) Try to create a fresh confirmed auth account
    const createRes = await authFetch('/admin/users', {
      method: 'POST',
      key: envNow().service,
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    let authUserId = '';
    let created = false;
    if (createRes.status >= 200 && createRes.status < 300) {
      authUserId = String((createRes.body as Record<string, unknown>)?.id || '');
      created = true;
    }

    const errMsg = String((createRes.body as Record<string, unknown>)?.msg || '');
    const alreadyExists =
      createRes.status === 422 ||
      /already.*(registered|exists)|email.*taken/i.test(errMsg);

    // 2) Account exists (created earlier by the OTP sign-in flow) → update it
    if (!created) {
      const existing = await findAuthUserByEmail(email);
      if (existing) {
        const upd = await authFetch(`/admin/users/${existing.id}`, {
          method: 'PUT',
          key: envNow().service,
          body: JSON.stringify({ password, email_confirm: true }),
        });
        if (upd.status >= 200 && upd.status < 300) {
          authUserId = existing.id;
        } else {
          return goTrueError(upd);
        }
      } else if (alreadyExists) {
        // Rare: user listed but lookup failed — surface a clear retryable error
        return err('AUTH_USER_LOOKUP_FAILED', 'Account exists but could not be updated. Try again.', 502);
      } else {
        return goTrueError(createRes);
      }
    }

    if (!authUserId) {
      return err('AUTH_USER_LOOKUP_FAILED', 'Could not resolve the auth account. Try again.', 502);
    }

    /* ── VERIFY the password actually works (never trust a silent create) ── */
    await new Promise((r) => setTimeout(r, 250)); // GoTrue propagation delay
    const verify = await signInWithPassword(email, password);
    if (verify.ok) {
      return { ok: true, data: { authUserId, created, verified: true } };
    }

    // Verification failed → force-set the password via admin PUT and re-verify
    const retryUpd = await authFetch(`/admin/users/${authUserId}`, {
      method: 'PUT',
      key: envNow().service,
      body: JSON.stringify({ password, email_confirm: true }),
    });
    if (retryUpd.status >= 200 && retryUpd.status < 300) {
      await new Promise((r) => setTimeout(r, 250));
      const verify2 = await signInWithPassword(email, password);
      if (verify2.ok) {
        return { ok: true, data: { authUserId, created, verified: true } };
      }
    }

    // Password could not be attached — tell the caller clearly so the UI can
    // fall back to OTP (instead of silently creating an un-loginable account).
    return err(
      'PASSWORD_VERIFY_FAILED',
      'Password could not be activated for this account. Please log in with OTP, then set your password.',
      502
    );
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'Password setup failed', 500);
  }
}

/** REAL password verification via Supabase Auth (grant_type=password). */
export async function signInWithPassword(
  email: string,
  password: string
): Promise<AuthResult<{ authUserId: string; emailConfirmed: boolean }>> {
  try {
    const res = await authFetch('/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.status === 200) {
      const user = (res.body?.user as Record<string, unknown>) || {};
      return {
        ok: true,
        data: {
          authUserId: String(user.id || ''),
          emailConfirmed: !!user.email_confirmed_at || !!user.confirmed_at,
        },
      };
    }
    return goTrueError(res);
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'Login failed', 500);
  }
}

/** Update the password of an existing GoTrue user by their auth user id. */
export async function changeAuthPassword(
  authUserId: string,
  password: string
): Promise<AuthResult<{ updated: true }>> {
  try {
    if (!envNow().service) return err('NO_SERVICE_KEY', 'Password service unavailable', 500);
    const res = await authFetch(`/admin/users/${authUserId}`, {
      method: 'PUT',
      key: envNow().service,
      body: JSON.stringify({ password }),
    });
    if (res.status >= 200 && res.status < 300) return { ok: true, data: { updated: true } };
    return goTrueError(res);
  } catch (e) {
    return err('NETWORK', e instanceof Error ? e.message : 'Password change failed', 500);
  }
}

/** Mark a GoTrue user's email as confirmed (after in-app OTP verification). */
export async function confirmAuthEmail(authUserId: string): Promise<boolean> {
  if (!envNow().service) return false;
  try {
    const res = await authFetch(`/admin/users/${authUserId}`, {
      method: 'PUT',
      key: envNow().service,
      body: JSON.stringify({ email_confirm: true }),
    });
    return res.status >= 200 && res.status < 300;
  } catch {
    return false;
  }
}

/** Delete a GoTrue user (admin cleanup / re-signup support). */
export async function deleteAuthUser(authUserId: string): Promise<boolean> {
  if (!envNow().service) return false;
  try {
    const res = await authFetch(`/admin/users/${authUserId}`, {
      method: 'DELETE',
      key: envNow().service,
    });
    return res.status >= 200 && res.status < 300;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Username credential ledger (users table has no username column —
// usernames + auth-user ids are tracked in the activity_log ledger)
// ---------------------------------------------------------------------------

export const CREDENTIALS_ACTION = 'USER_CREDENTIALS';
export const CREDENTIALS_ENTITY = 'USER_CREDENTIALS';

export interface StoredCredentials {
  username?: string;
  authUserId?: string;
  email?: string;
  updatedAt?: string;
}

/**
 * Fetch the stored credentials row for an app user id.
 */
export async function getUserCredentials(appUserId: string): Promise<StoredCredentials | null> {
  try {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase
      .from('activity_log')
      .select('*')
      .eq('action', CREDENTIALS_ACTION)
      .eq('entity_type', CREDENTIALS_ENTITY)
      .eq('entity_id', appUserId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) return null;
    try {
      const parsed = typeof data[0].details === 'string' ? JSON.parse(data[0].details) : data[0].details;
      return (parsed && typeof parsed === 'object' ? parsed : null) as StoredCredentials | null;
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

/** Save (upsert) the credential ledger row for an app user id. */
export async function saveUserCredentials(
  appUserId: string,
  creds: StoredCredentials
): Promise<void> {
  const { supabase } = await import('@/lib/supabase');
  const { getSystemActorId } = await import('@/lib/otp-pool');
  const actor = await getSystemActorId().catch(() => 'admin-1');

  const existing = await getUserCredentials(appUserId);
  const details = JSON.stringify({ ...(existing || {}), ...creds, updatedAt: new Date().toISOString() });

  const { data } = await supabase
    .from('activity_log')
    .select('id')
    .eq('action', CREDENTIALS_ACTION)
    .eq('entity_type', CREDENTIALS_ENTITY)
    .eq('entity_id', appUserId)
    .order('created_at', { ascending: false })
    .limit(1);

  const rowId = (data as Array<{ id: string }> | null)?.[0]?.id;
  if (rowId) {
    await supabase.from('activity_log').update({ details }).eq('id', rowId);
  } else {
    await supabase.from('activity_log').insert({
      owner_id: actor,
      action: CREDENTIALS_ACTION,
      entity_type: CREDENTIALS_ENTITY,
      entity_id: appUserId,
      details,
    });
  }
}

/** Resolve an email from a username via the credential ledger. */
export async function findEmailByUsername(username: string): Promise<string | null> {
  try {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase
      .from('activity_log')
      .select('details')
      .eq('action', CREDENTIALS_ACTION)
      .eq('entity_type', CREDENTIALS_ENTITY)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error || !data) return null;
    const needle = username.toLowerCase();
    for (const row of data) {
      try {
        const d = typeof row.details === 'string' ? JSON.parse(row.details) : row.details;
        if (d && typeof d.username === 'string' && d.username.toLowerCase() === needle && d.email) {
          return String(d.email);
        }
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Check username availability across the credential ledger. */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  try {
    const { supabase } = await import('@/lib/supabase');
    const { data, error } = await supabase
      .from('activity_log')
      .select('details')
      .eq('action', CREDENTIALS_ACTION)
      .eq('entity_type', CREDENTIALS_ENTITY)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error || !data) return true;
    const needle = username.toLowerCase();
    for (const row of data) {
      try {
        const d = typeof row.details === 'string' ? JSON.parse(row.details) : row.details;
        if (d && typeof d.username === 'string' && d.username.toLowerCase() === needle) return false;
      } catch {
        continue;
      }
    }
  } catch {
    return true;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Validation helpers shared by API routes
// ---------------------------------------------------------------------------

export const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'stayeg', 'stayease', 'root', 'support', 'help',
  'owner', 'tenant', 'moderator', 'superuser', 'api', 'official', 'staff',
]);

export function validateUsername(username: string): { ok: boolean; message: string } {
  const u = username.trim();
  if (u.length < 3) return { ok: false, message: 'User ID must be at least 3 characters' };
  if (u.length > 20) return { ok: false, message: 'User ID must be at most 20 characters' };
  if (!/^[a-zA-Z0-9_]+$/.test(u)) return { ok: false, message: 'User ID can only contain letters, numbers and underscore' };
  if (RESERVED_USERNAMES.has(u.toLowerCase())) return { ok: false, message: 'That User ID is reserved. Please choose another.' };
  return { ok: true, message: '' };
}

export function validatePassword(password: string): { ok: boolean; message: string } {
  if (!password || password.length < 8) return { ok: false, message: 'Password must be at least 8 characters' };
  if (password.length > 128) return { ok: false, message: 'Password is too long' };
  if (!/[A-Za-z]/.test(password)) return { ok: false, message: 'Password must contain at least one letter' };
  if (!/[0-9]/.test(password)) return { ok: false, message: 'Password must contain at least one number' };
  return { ok: true, message: '' };
}
