/**
 * StayEg — Main Admin control plane (SERVER ONLY)
 * ================================================
 * The founder asked for a dedicated admin login that works ONLY with
 * a User ID + password (NO OTP) and full control over:
 *   1. Other admin accounts (create / reset / disable / delete manually)
 *   2. AI agents access (switch the AI brains on/off per module)
 *
 * Design (follows the established no-DDL patterns of this codebase):
 *  - Admin accounts are rows in the existing `users` table with
 *    role='ADMIN'. Their REAL password check runs through Supabase
 *    Auth (GoTrue) — the same battle-tested path as tenant/owner login.
 *  - Each admin gets an internal email `<username>@admins.stayeg.in`
 *    (never used for email — only as the GoTrue identity).
 *  - The username → internal-email mapping lives in the activity_log
 *    credential ledger (`USER_CREDENTIALS`), exactly like tenant User IDs.
 *  - AI agent access flags live in the activity_log ledger as a single
 *    AGENT_ACCESS / GLOBAL row with a JSONB `flags` object.
 *
 * IMPORTANT: every DB touch here uses the SERVICE-ROLE client
 * (`supabaseAdmin`). The security-hardening migration restricted
 * `activity_log` SELECT to the row owner / ADMIN JWT / service role, so
 * the anon client cannot read the ledger from API routes — the service
 * role client is required for the control plane to work server-side.
 *
 * The MAIN ADMIN (super admin) is self-seeded on first login:
 *   User ID  : AdminStayEg
 *   Password : Admin@Stay#Eg1998
 */

import { supabaseAdmin } from '@/lib/supabase-admin';
import { verifyToken, extractToken } from '@/lib/jwt';
import {
  setAuthPassword,
  signInWithPassword,
  findAuthUserByEmail,
  deleteAuthUser,
} from '@/lib/supabase-auth';

// ---------------------------------------------------------------------------
// Main admin identity (the founder's own login — managed here, not by OTP)
// ---------------------------------------------------------------------------

export const MAIN_ADMIN_USERNAME = 'AdminStayEg';
export const MAIN_ADMIN_EMAIL = 'adminstayeg@admins.stayeg.in';
const MAIN_ADMIN_PASSWORD = 'Admin@Stay#Eg1998';
export const MAIN_ADMIN_NAME = 'StayEg Main Admin';

/** Internal GoTrue identity email for any admin username. */
export function adminEmailForUsername(username: string): string {
  return `${username.toLowerCase().replace(/[^a-z0-9_]/g, '')}@admins.stayeg.in`;
}

export function isMainAdminEmail(email?: string | null): boolean {
  return String(email || '').toLowerCase() === MAIN_ADMIN_EMAIL;
}

// ---------------------------------------------------------------------------
// Credential ledger helpers (service-role — RLS-proof)
// ---------------------------------------------------------------------------

const CREDENTIALS_ACTION = 'USER_CREDENTIALS';
const CREDENTIALS_ENTITY = 'USER_CREDENTIALS';

interface StoredCredentials {
  username?: string;
  authUserId?: string;
  email?: string;
  updatedAt?: string;
}

async function saveLedgerCredentials(appUserId: string, creds: StoredCredentials): Promise<void> {
  try {
    const existing = await readLedgerCredentials(appUserId);
    const details = JSON.stringify({ ...(existing || {}), ...creds, updatedAt: new Date().toISOString() });
    const { data } = await supabaseAdmin
      .from('activity_log')
      .select('id')
      .eq('action', CREDENTIALS_ACTION)
      .eq('entity_type', CREDENTIALS_ENTITY)
      .eq('entity_id', appUserId)
      .order('created_at', { ascending: false })
      .limit(1);
    const rowId = (data as Array<{ id: string }> | null)?.[0]?.id;
    if (rowId) {
      await supabaseAdmin.from('activity_log').update({ details }).eq('id', rowId);
    } else {
      await supabaseAdmin.from('activity_log').insert({
        owner_id: appUserId,
        pg_id: null,
        action: CREDENTIALS_ACTION,
        entity_type: CREDENTIALS_ENTITY,
        entity_id: appUserId,
        details,
      });
    }
  } catch (e) {
    console.warn('saveLedgerCredentials failed:', e instanceof Error ? e.message : e);
  }
}

async function readLedgerCredentials(appUserId: string): Promise<StoredCredentials | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('activity_log')
      .select('details')
      .eq('action', CREDENTIALS_ACTION)
      .eq('entity_type', CREDENTIALS_ENTITY)
      .eq('entity_id', appUserId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) return null;
    const parsed = typeof data[0].details === 'string' ? JSON.parse(data[0].details) : data[0].details;
    return (parsed && typeof parsed === 'object' ? parsed : null) as StoredCredentials | null;
  } catch {
    return null;
  }
}

/** Resolve an email from a username via the credential ledger (service role). */
export async function findAdminEmailByUsername(username: string): Promise<string | null> {
  try {
    const { data, error } = await supabaseAdmin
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

// ---------------------------------------------------------------------------
// Main admin self-seeding (idempotent — safe to call on every admin login)
// ---------------------------------------------------------------------------

/**
 * Make sure the MAIN ADMIN account exists (users row + GoTrue password +
 * credential ledger). Returns the users-table row.
 */
export async function ensureMainAdmin(): Promise<Record<string, unknown> | null> {
  try {
    // 1) Already mapped in the ledger?
    const knownEmail = await findAdminEmailByUsername(MAIN_ADMIN_USERNAME);
    const email = (knownEmail || MAIN_ADMIN_EMAIL).toLowerCase();

    // 2) App user row exists?
    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
      .eq('email', email)
      .limit(1);

    let user = existing?.[0] || null;

    if (!user) {
      // 3) Create the app user row (role ADMIN, pre-approved + verified)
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
        .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
        .single();
      if (createErr || !created) {
        console.error('ensureMainAdmin: users insert failed:', createErr?.message);
        return null;
      }
      user = created;
    }

    // 4) Ledger mapping (username → email)
    await saveLedgerCredentials(String(user.id), {
      username: MAIN_ADMIN_USERNAME,
      email,
    });

    // 5) GoTrue password (creates or repairs the auth account, then verifies)
    const auth = await setAuthPassword(email, MAIN_ADMIN_PASSWORD);
    if (!auth.ok) {
      console.error('ensureMainAdmin: GoTrue password setup failed:', auth.message);
    }

    return user;
  } catch (e) {
    console.error('ensureMainAdmin error:', e);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Request authentication for the new admin endpoints
// ---------------------------------------------------------------------------

export type AdminAuth =
  | { ok: true; via: 'secret' | 'token'; userId?: string; email?: string; isMainAdmin: boolean }
  | { ok: false; status: number; message: string };

/**
 * Accepts EITHER the x-admin-secret header (existing admin tooling) OR a
 * Bearer JWT belonging to a role='ADMIN' user.
 *
 * `manageAccounts=true` additionally requires the caller to be the MAIN
 * ADMIN (only the founder manages other admins) or present the secret.
 */
export async function requireAdminAuth(
  request: Request,
  opts: { manageAccounts?: boolean } = {}
): Promise<AdminAuth> {
  const secret = process.env.ADMIN_SECRET || '';
  const provided = request.headers.get('x-admin-secret');

  // Path 1: platform secret (server-to-server / dashboard tooling)
  if (secret && provided && provided === secret) {
    return { ok: true, via: 'secret', isMainAdmin: true };
  }

  // Path 2: admin JWT session (the dedicated admin login)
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
// Admin login (ID + password only — NO OTP anywhere on this path)
// ---------------------------------------------------------------------------

export interface AdminLoginResult {
  ok: boolean;
  status: number;
  message?: string;
  code?: string;
  user?: Record<string, unknown>;
}

export async function adminLogin(username: string, password: string): Promise<AdminLoginResult> {
  const id = username.trim();
  if (!id || !password) {
    return { ok: false, status: 400, message: 'Admin ID and password are required', code: 'MISSING_FIELDS' };
  }

  // Self-heal: guarantee the main admin exists before the first login
  if (id.toLowerCase() === MAIN_ADMIN_USERNAME.toLowerCase()) {
    await ensureMainAdmin();
  }

  // Resolve the identifier → users-table row with role ADMIN
  const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';
  let user: Record<string, unknown> | null = null;
  let email = '';

  if (id.includes('@')) {
    email = id.toLowerCase();
    const { data } = await supabaseAdmin.from('users').select(baseSelect).eq('email', email).limit(1);
    user = data?.[0] || null;
  } else {
    const ledgerEmail = await findAdminEmailByUsername(id);
    if (ledgerEmail) {
      email = ledgerEmail.toLowerCase();
      const { data } = await supabaseAdmin.from('users').select(baseSelect).eq('email', email).limit(1);
      user = data?.[0] || null;
    }
    if (!user) {
      // Also try the derived internal email directly (ledger may lag)
      const derived = adminEmailForUsername(id);
      const { data } = await supabaseAdmin.from('users').select(baseSelect).eq('email', derived).limit(1);
      if (data?.[0]) {
        user = data[0];
        email = derived;
      }
    }
  }

  if (!user) {
    return { ok: false, status: 404, message: 'Admin ID not found', code: 'ADMIN_NOT_FOUND' };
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
  const auth = await signInWithPassword(email, password);
  if (!auth.ok) {
    return {
      ok: false,
      status: 401,
      message: 'Incorrect admin ID or password',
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
}

export const DEFAULT_AGENT_ACCESS: AgentAccessFlags = {
  master: true,
  ai_team: true,
  chat: true,
  voice: true,
  telegram: true,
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
  _accessCache = { flags: { ...DEFAULT_AGENT_ACCESS }, at: Date.now() };
  return { ...DEFAULT_AGENT_ACCESS };
}

export async function setAgentAccess(
  patch: Partial<AgentAccessFlags>,
  actor: { id: string; name?: string | null }
): Promise<AgentAccessFlags> {
  const current = await getAgentAccess(true);
  const flags: AgentAccessFlags = { ...current, ...patch };

  const details = JSON.stringify({
    flags,
    updatedBy: actor.id,
    updatedByName: String(actor.name || ''),
    updatedAt: new Date().toISOString(),
  });

  // owner_id has a FK to users(id) — resolve a REAL system user id for the
  // ledger row (same pattern as saveUserCredentials in supabase-auth.ts).
  let ownerId = actor.id;
  try {
    const { getSystemActorId } = await import('@/lib/otp-pool');
    const sysId = await getSystemActorId();
    if (sysId) ownerId = sysId;
  } catch { /* keep actor.id */ }

  // Replace the single config row (keep exactly one authoritative row)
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
// Admin account management (create / reset / disable / delete)
// ---------------------------------------------------------------------------

export interface CreateAdminInput {
  username: string;
  name: string;
  password: string;
}

export async function createAdminAccount(
  input: CreateAdminInput
): Promise<{ ok: boolean; message: string; user?: Record<string, unknown> }> {
  const username = input.username.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return { ok: false, message: 'Admin ID must be 3-20 letters, numbers or underscore' };
  }
  if (username.toLowerCase() === MAIN_ADMIN_USERNAME.toLowerCase()) {
    return { ok: false, message: 'That Admin ID is reserved for the main admin' };
  }
  if (!input.password || input.password.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters' };
  }

  const email = adminEmailForUsername(username);

  // Duplicate check (ledger + users table)
  const ledgerEmail = await findAdminEmailByUsername(username);
  if (ledgerEmail) return { ok: false, message: 'That Admin ID is already taken' };
  const { data: dupe } = await supabaseAdmin.from('users').select('id').eq('email', email).limit(1);
  if (dupe?.[0]) return { ok: false, message: 'That Admin ID is already taken' };

  // 1) GoTrue account (real password, email pre-confirmed)
  const auth = await setAuthPassword(email, input.password);
  if (!auth.ok) {
    return { ok: false, message: 'Could not create the login: ' + auth.message };
  }

  // 2) App users row
  const { data: created, error: createErr } = await supabaseAdmin
    .from('users')
    .insert({
      name: input.name?.trim() || username,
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

  // 3) Ledger mapping
  await saveLedgerCredentials(String(created.id), { username, email });

  return { ok: true, message: 'Admin created', user: created };
}

export async function listAdminAccounts(): Promise<Record<string, unknown>[]> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
    .eq('role', 'ADMIN')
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
