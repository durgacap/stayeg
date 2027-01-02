/**
 * StayEg — Main Admin control plane (SERVER ONLY)
 * ================================================
 * SECURITY LOCKDOWN (founder's order):
 *   1. The ONLY admin is the founder: durgabizmeals@gmail.com.
 *   2. The old AdminStayEg ID and every other ADMIN/STAFF account were
 *      DISABLED — one outside visitor ("Tripura") was able to chat inside
 *      the Company OS as if she were the founder. That hole is closed.
 *   3. Only the main admin can GRANT access to someone else (create an
 *      account for them from the dashboard). Nobody else can get in.
 *   4. Admin APIs accept ONLY a real JWT session — the shared-secret path
 *      is gone from this module (server-to-server callers keep using
 *      process.env.ADMIN_SECRET through requireAdminSecret, whose value
 *      was rotated after it leaked in the client bundle).
 *
 * Design (unchanged architecture):
 *  - Admin accounts are rows in the existing `users` table with
 *    role='ADMIN'. Their REAL password check runs through Supabase
 *    Auth (GoTrue) — the same battle-tested path as tenant/owner login.
 *  - AI agent access flags live in the activity_log ledger as a single
 *    AGENT_ACCESS / GLOBAL row with a JSONB `flags` object.
 *
 * IMPORTANT: every DB touch here uses the SERVICE-ROLE client
 * (`supabaseAdmin`) so RLS cannot block the control plane.
 *
 * The MAIN ADMIN (super admin) email is durgabizmeals@gmail.com.
 * Optional password bootstrap reads process.env.ADMIN_BOOTSTRAP_PASSWORD
 * (no hardcoded credentials in source code).
 */

import { isSupabaseReady } from '@/lib/supabase';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { verifyToken, extractToken } from '@/lib/jwt';
import {
  hasActiveFirebaseSession,
  currentFirebaseUid,
  fsGetDoc,
  fsCreateDoc,
  fsUpdateDoc,
} from '@/lib/firebase/firestore-rest';
import {
  setAuthPassword,
  signInWithPassword,
  findAuthUserByEmail,
  deleteAuthUser,
} from '@/lib/supabase-auth';

// ---------------------------------------------------------------------------
// Main admin identity (the founder's own login — managed here, not by OTP)
// ---------------------------------------------------------------------------

export const MAIN_ADMIN_EMAIL = 'durgabizmeals@gmail.com';
export const MAIN_ADMIN_NAME = 'BizMeals Founder';

/**
 * The retired main-admin ID. Any attempt to use it is rejected outright
 * so nobody (including the founder's own muscle memory) can resurrect it.
 */
export const RETIRED_ADMIN_USERNAME = 'adminstayeg';

export function isMainAdminEmail(email?: string | null): boolean {
  return String(email || '').toLowerCase() === MAIN_ADMIN_EMAIL;
}

// ---------------------------------------------------------------------------
// Main admin self-seeding (idempotent — safe to call on every admin login)
// ---------------------------------------------------------------------------

/**
 * Make sure the MAIN ADMIN account exists (users row + GoTrue password).
 * If a row already exists for the founder's email with the wrong role
 * (e.g. an old TENANT/OWNER signup with the same email) it is upgraded to
 * ADMIN. ALSO runs the lockdown sweep: every other ADMIN / STAFF account
 * is disabled (is_approved=false) — only the founder (or someone the
 * founder explicitly re-grants access to from the dashboard) may log in.
 */
export async function ensureMainAdmin(): Promise<Record<string, unknown> | null> {
  try {
    const email = MAIN_ADMIN_EMAIL;
    const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

    // 1) App user row exists?
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select(baseSelect)
      .eq('email', email)
      .limit(1);

    let user = existing?.[0] || null;

    if (!user) {
      // 2) Create the app user row (role ADMIN, pre-approved + verified)
      const { data: created, error: createErr } = await supabaseAdmin
        .from('users')
        .insert({
          name: MAIN_ADMIN_NAME,
          email,
          phone: null,
          role: 'ADMIN',
          is_verified: true,
          is_approved: true,
          city: 'Bangalore',
        })
        .select(baseSelect)
        .single();
      if (createErr || !created) {
        console.error('ensureMainAdmin: users insert failed:', createErr?.message);
        return null;
      }
      user = created;
    } else if (user.role !== 'ADMIN' || user.is_approved === false) {
      // 3) The founder's email exists with the wrong role / disabled — fix it.
      const { data: fixed, error: fixErr } = await supabaseAdmin
        .from('users')
        .update({ role: 'ADMIN', is_approved: true, is_verified: true, updated_at: new Date().toISOString() })
        .eq('email', email)
        .select(baseSelect)
        .single();
      if (fixErr || !fixed) {
        console.error('ensureMainAdmin: role upgrade failed:', fixErr?.message);
      } else {
        user = fixed;
        console.warn('ensureMainAdmin: upgraded existing row for the founder email to ADMIN');
      }
    }

    // 4) GoTrue password bootstrap (only when ADMIN_BOOTSTRAP_PASSWORD env var is set)
    const bootstrapPassword = (process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim();
    if (bootstrapPassword) {
      const auth = await setAuthPassword(email, bootstrapPassword);
      if (!auth.ok) {
        console.error('ensureMainAdmin: GoTrue password setup failed:', auth.message);
      }
    }

    // 5) Lockdown sweep — idempotent, runs on every admin login so any
    //    account created OUTSIDE the founder's control gets killed fast.
    await lockdownOtherPrivilegedAccounts();

    return user;
  } catch (e) {
    console.error('ensureMainAdmin error:', e);
    return null;
  }
}

/**
 * Disable every ADMIN / STAFF account that is NOT the main admin.
 * Only the main admin can re-enable accounts (dashboard → Access Control).
 */
export async function lockdownOtherPrivilegedAccounts(): Promise<number> {
  let disabled = 0;
  try {
    const { data: rows } = await supabaseAdmin
      .from('users')
      .select('id,email,role,is_approved')
      .in('role', ['ADMIN', 'STAFF'])
      .limit(500);
    for (const row of rows || []) {
      const rowEmail = String((row as { email?: string }).email || '').toLowerCase();
      const isMain = rowEmail === MAIN_ADMIN_EMAIL;
      const approved = (row as { is_approved?: boolean }).is_approved !== false;
      if (!isMain && approved) {
        await supabaseAdmin
          .from('users')
          .update({ is_approved: false, updated_at: new Date().toISOString() })
          .eq('id', String((row as { id?: string }).id || ''));
        disabled += 1;
        console.warn(`lockdownOtherPrivilegedAccounts: disabled ${rowEmail} (role ${(row as { role?: string }).role})`);
      }
    }
  } catch (e) {
    console.error('lockdownOtherPrivilegedAccounts error:', e);
  }
  return disabled;
}

// ---------------------------------------------------------------------------
// Request authentication for the admin endpoints
// ---------------------------------------------------------------------------

export type AdminAuth =
  | { ok: true; via: 'token'; userId?: string; email?: string; isMainAdmin: boolean }
  | { ok: false; status: number; message: string };

/**
 * JWT ONLY. The old x-admin-secret path was removed from here — the secret
 * value leaked through the client bundle once, which is exactly how an
 * outsider reached the OS control plane. Server-to-server callers (Telegram
 * bridge, cron) still use process.env.ADMIN_SECRET via requireAdminSecret.
 * `manageAccounts=true` additionally requires the MAIN ADMIN (founder).
 */
export async function requireAdminAuth(
  request: Request,
  opts: { manageAccounts?: boolean } = {}
): Promise<AdminAuth> {
  // Admin JWT session (the dedicated admin login) — the only way in
  const token = extractToken(request.headers.get('authorization'));
  if (token) {
    const payload = await verifyToken(token);
    if (payload) {
      const { data: user } = await supabaseAdmin
        .from('users')
        .select('id,email,role,is_approved')
        .eq('id', payload.userId)
        .limit(1);
      const u = user?.[0];
      if (u && u.role === 'ADMIN') {
        if (u.is_approved === false) {
          return { ok: false, status: 403, message: 'This admin account has been disabled by the main admin' };
        }
        const main = isMainAdminEmail(String(u.email));
        if (opts.manageAccounts && !main) {
          return { ok: false, status: 403, message: 'Only the main admin can manage admin accounts' };
        }
        return { ok: true, via: 'token', userId: String(u.id), email: String(u.email), isMainAdmin: main };
      }
    }
  }

  return { ok: false, status: 401, message: 'Admin authentication required' };
}

// ---------------------------------------------------------------------------
// Admin login (EMAIL + password only — NO OTP, no User IDs)
// Only durgabizmeals@gmail.com and accounts the founder explicitly granted
// access to can pass this gate.
// ---------------------------------------------------------------------------

export interface AdminLoginResult {
  ok: boolean;
  status: number;
  message?: string;
  code?: string;
  user?: Record<string, unknown>;
}

export async function adminLogin(identifier: string, password: string): Promise<AdminLoginResult> {
  const id = identifier.trim().toLowerCase();
  if (!id || !password) {
    return { ok: false, status: 400, message: 'Admin email and password are required', code: 'MISSING_FIELDS' };
  }

  // The retired User ID must never work again — reject it clearly.
  if (!id.includes('@')) {
    if (id.startsWith('adminstayeg')) {
      return {
        ok: false,
        status: 403,
        message: 'User IDs are retired. Sign in with the admin email (durgabizmeals@gmail.com).',
        code: 'ADMIN_ID_RETIRED',
      };
    }
    return { ok: false, status: 400, message: 'Sign in with the admin email, not a User ID', code: 'EMAIL_REQUIRED' };
  }

  // Self-heal: guarantee the main admin exists (and the lockdown sweep runs)
  if (id === MAIN_ADMIN_EMAIL) {
    await ensureMainAdmin();
  }

  // Resolve the email → users-table row with role ADMIN
  const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';
  const { data } = await supabaseAdmin.from('users').select(baseSelect).eq('email', id).limit(1);
  const user: Record<string, unknown> | null = data?.[0] || null;

  if (!user) {
    return { ok: false, status: 404, message: 'No admin account exists for this email', code: 'ADMIN_NOT_FOUND' };
  }
  if (user.role !== 'ADMIN') {
    return { ok: false, status: 403, message: 'This account is not an admin account', code: 'NOT_ADMIN' };
  }
  if (user.is_approved === false) {
    return {
      ok: false,
      status: 403,
      message: 'This admin account has been disabled by the main admin',
      code: 'ADMIN_DISABLED',
    };
  }

  // Real password check through Supabase Auth
  const auth = await signInWithPassword(id, password);
  if (!auth.ok) {
    return {
      ok: false,
      status: 401,
      message: 'Incorrect admin email or password',
      code: 'INVALID_CREDENTIALS',
    };
  }

  return { ok: true, status: 200, user };
}

// ---------------------------------------------------------------------------
// AI agent access control (the founder's on/off switches)
// ---------------------------------------------------------------------------

export interface AgentAccessFlags {
  /** Master switch — when OFF every AI brain is stopped. */
  master: boolean;
  /** AI Agent Team hub (/api/ai-team/chat). */
  ai_team: boolean;
  /** Tenant + Owner AI chat assistant (/api/ai-chat). */
  chat: boolean;
  /** Voice features (TTS + ASR). */
  voice: boolean;
  /** Telegram agent bridge. */
  telegram: boolean;
  /** Autonomous Tech Team: monitor + auto-fix platform issues. */
  ops_autofix: boolean;
}

export const DEFAULT_AGENT_ACCESS: AgentAccessFlags = {
  master: true,
  ai_team: true,
  chat: true,
  voice: true,
  telegram: true,
  ops_autofix: true,
};

const AGENT_ACCESS_TYPE = 'AGENT_ACCESS';
const AGENT_ACCESS_ID = 'GLOBAL';

/** 30s in-process cache so per-message gates never hammer the DB. */
let _accessCache: { flags: AgentAccessFlags; at: number } | null = null;
const ACCESS_CACHE_MS = 30_000;

export async function getAgentAccess(force = false): Promise<AgentAccessFlags> {
  if (!force && _accessCache && Date.now() - _accessCache.at < ACCESS_CACHE_MS) {
    return _accessCache.flags;
  }

  // Primary store: Firebase Firestore (agent_access_config/GLOBAL)
  if (hasActiveFirebaseSession()) {
    try {
      const doc = await fsGetDoc<Record<string, unknown>>('agent_access_config/GLOBAL');
      if (doc) {
        const merged: AgentAccessFlags = {
          master: typeof doc.data.master === 'boolean' ? doc.data.master : DEFAULT_AGENT_ACCESS.master,
          ai_team: typeof doc.data.ai_team === 'boolean' ? doc.data.ai_team : DEFAULT_AGENT_ACCESS.ai_team,
          chat: typeof doc.data.chat === 'boolean' ? doc.data.chat : DEFAULT_AGENT_ACCESS.chat,
          voice: typeof doc.data.voice === 'boolean' ? doc.data.voice : DEFAULT_AGENT_ACCESS.voice,
          telegram: typeof doc.data.telegram === 'boolean' ? doc.data.telegram : DEFAULT_AGENT_ACCESS.telegram,
          ops_autofix: typeof doc.data.ops_autofix === 'boolean' ? doc.data.ops_autofix : DEFAULT_AGENT_ACCESS.ops_autofix,
        };
        _accessCache = { flags: merged, at: Date.now() };
        return merged;
      }
    } catch {
      // fall through
    }
  }

  if (isSupabaseReady()) {
    try {
      const { data, error } = await supabaseAdmin
        .from('activity_log')
        .select('details')
        .eq('action', AGENT_ACCESS_TYPE)
        .eq('entity_type', AGENT_ACCESS_TYPE)
        .eq('entity_id', AGENT_ACCESS_ID)
        .order('created_at', { ascending: false })
        .limit(1);
      if (!error && data?.[0]) {
        const raw = typeof data[0].details === 'string' ? JSON.parse(data[0].details) : data[0].details;
        const flags = (raw?.flags || {}) as Partial<AgentAccessFlags>;
        const merged: AgentAccessFlags = { ...DEFAULT_AGENT_ACCESS, ...flags };
        _accessCache = { flags: merged, at: Date.now() };
        return merged;
      }
    } catch {
      // fall through to defaults
    }
  }

  _accessCache = { flags: { ...DEFAULT_AGENT_ACCESS }, at: Date.now() };
  return { ...DEFAULT_AGENT_ACCESS };
}

export async function setAgentAccess(
  patch: Partial<AgentAccessFlags>,
  actor: { id: string; name?: string | null }
): Promise<AgentAccessFlags> {
  const current = await getAgentAccess(true);
  const flags: AgentAccessFlags = { ...current, ...patch };

  // Primary store: Firebase Firestore (agent_access_config/GLOBAL)
  if (hasActiveFirebaseSession()) {
    const uid = currentFirebaseUid() || actor.id;
    const payload = {
      ...flags,
      updatedBy: String(uid).slice(0, 128),
      updatedByName: String(actor.name || '').slice(0, 120),
    };
    try {
      const existing = await fsGetDoc('agent_access_config/GLOBAL');
      if (existing) {
        await fsUpdateDoc('agent_access_config/GLOBAL', payload, ['updatedAt']);
      } else {
        await fsCreateDoc('agent_access_config', 'GLOBAL', payload, ['updatedAt']);
      }
      _accessCache = { flags, at: Date.now() };
      return flags;
    } catch (e) {
      console.error('setAgentAccess firestore failed:', e instanceof Error ? e.message : e);
    }
  }

  if (isSupabaseReady()) {
    const details = JSON.stringify({
      flags,
      updatedBy: actor.id,
      updatedByName: String(actor.name || ''),
      updatedAt: new Date().toISOString(),
    });

    let ownerId = actor.id;
    try {
      const { getSystemActorId } = await import('@/lib/otp-pool');
      const sysId = await getSystemActorId();
      if (sysId) ownerId = sysId;
    } catch { /* keep actor.id */ }

    const { data: existing } = await supabaseAdmin
      .from('activity_log')
      .select('id')
      .eq('action', AGENT_ACCESS_TYPE)
      .eq('entity_type', AGENT_ACCESS_TYPE)
      .eq('entity_id', AGENT_ACCESS_ID)
      .order('created_at', { ascending: false })
      .limit(1);

    if (existing?.[0]?.id) {
      await supabaseAdmin.from('activity_log').update({ details }).eq('id', existing[0].id);
    } else {
      const { error } = await supabaseAdmin.from('activity_log').insert({
        owner_id: ownerId,
        pg_id: null,
        action: AGENT_ACCESS_TYPE,
        entity_type: AGENT_ACCESS_TYPE,
        entity_id: AGENT_ACCESS_ID,
        details,
      });
      if (error) {
        console.error('setAgentAccess insert failed:', error.message);
      }
    }
  }

  _accessCache = { flags, at: Date.now() };
  return flags;
}

/** Convenience gate for AI routes — returns an error message when blocked. */
export async function agentModuleGate(
  module: keyof Omit<AgentAccessFlags, 'master'>
): Promise<string | null> {
  try {
    const access = await getAgentAccess();
    if (!access.master) return 'AI agents are temporarily switched off by the main admin.';
    if (!access[module]) return `This AI module (${module}) is currently switched off by the main admin.`;
    return null;
  } catch {
    return null; // never block AI on a control-plane outage
  }
}

// ---------------------------------------------------------------------------
// Admin account management (grant / reset / disable / delete)
// ---------------------------------------------------------------------------

export interface CreateAdminInput {
  email: string;
  name: string;
  password: string;
}

export async function createAdminAccount(
  input: CreateAdminInput
): Promise<{ ok: boolean; message: string; user?: Record<string, unknown> }> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: 'Enter a valid email address for the new admin' };
  }
  if (isMainAdminEmail(email)) {
    return { ok: false, message: 'That email is already the main admin' };
  }
  if (!input.password || input.password.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters' };
  }

  // Duplicate check (users table + Supabase Auth)
  const { data: dupe } = await supabaseAdmin.from('users').select('id').eq('email', email).limit(1);
  if (dupe?.[0]) return { ok: false, message: 'An account with that email already exists' };

  // 1) GoTrue account (real password, email pre-confirmed)
  const auth = await setAuthPassword(email, input.password);
  if (!auth.ok) {
    return { ok: false, message: 'Could not create the login: ' + auth.message };
  }

  // 2) App users row
  const { data: created, error: createErr } = await supabaseAdmin
    .from('users')
    .insert({
      name: input.name?.trim() || email.split('@')[0],
      email,
      role: 'ADMIN',
      is_verified: true,
      is_approved: true,
      city: 'Bangalore',
    })
    .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
    .single();

  if (createErr || !created) {
    // Roll the GoTrue account back so a retry starts clean
    const g = await findAuthUserByEmail(email);
    if (g) await deleteAuthUser(g.id).catch(() => {});
    return { ok: false, message: 'Could not save the admin account: ' + (createErr?.message || 'unknown') };
  }

  return { ok: true, message: 'Admin access granted', user: created };
}

export async function listAdminAccounts(): Promise<Record<string, unknown>[]> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
    .in('role', ['ADMIN', 'STAFF'])
    .order('created_at', { ascending: true });
  if (error) return [];
  return data || [];
}

export async function deleteAdminAccount(adminId: string): Promise<{ ok: boolean; message: string }> {
  const { data } = await supabaseAdmin
    .from('users')
    .select('id,email,role')
    .eq('id', adminId)
    .limit(1);
  const u = data?.[0];
  if (!u) return { ok: false, message: 'Admin not found' };
  if (u.role !== 'ADMIN') return { ok: false, message: 'Not an admin account' };
  if (isMainAdminEmail(String(u.email))) {
    return { ok: false, message: 'The main admin account cannot be deleted' };
  }

  await supabaseAdmin.from('users').delete().eq('id', adminId);
  const g = await findAuthUserByEmail(String(u.email));
  if (g) await deleteAuthUser(g.id).catch(() => {});

  return { ok: true, message: 'Admin removed' };
}

export async function setAdminAccountStatus(
  adminId: string,
  active: boolean
): Promise<{ ok: boolean; message: string }> {
  const { data } = await supabaseAdmin
    .from('users')
    .select('id,email,role')
    .eq('id', adminId)
    .limit(1);
  const u = data?.[0];
  if (!u) return { ok: false, message: 'Admin not found' };
  if (u.role !== 'ADMIN') return { ok: false, message: 'Not an admin account' };
  if (!active && isMainAdminEmail(String(u.email))) {
    return { ok: false, message: 'The main admin account cannot be disabled' };
  }
  const { error } = await supabaseAdmin
    .from('users')
    .update({ is_approved: active, updated_at: new Date().toISOString() })
    .eq('id', adminId);
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: active ? 'Admin enabled' : 'Admin disabled' };
}

export async function resetAdminPassword(
  adminId: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  if (!newPassword || newPassword.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters' };
  }
  const { data } = await supabaseAdmin
    .from('users')
    .select('id,email,role')
    .eq('id', adminId)
    .limit(1);
  const u = data?.[0];
  if (!u || u.role !== 'ADMIN') return { ok: false, message: 'Admin not found' };

  const auth = await setAuthPassword(String(u.email), newPassword);
  if (!auth.ok) return { ok: false, message: 'Could not set the password: ' + auth.message };
  return { ok: true, message: 'Password updated' };
}
