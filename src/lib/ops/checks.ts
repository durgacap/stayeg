/**
 * StayEg OS — Autonomous Tech Team: HEALTH CHECKS
 * ===============================================
 * Real, zero-cost probes across the whole platform. Every check returns
 * PASS / WARN / FAIL with latency and a short detail. These are the same
 * signals the agent team uses to find and fix problems automatically.
 *
 * Check classes:
 *   - infrastructure : server, database (SQLite/Prisma), Supabase, env vars
 *   - product routes : public page, PG directory, public assistant, AI chat
 *   - internal tools : admin login page, voice service (talking mode)
 */

import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';

export type CheckStatus = 'PASS' | 'WARN' | 'FAIL';

export interface CheckResult {
  id: string;
  label: string;
  group: 'infrastructure' | 'product' | 'internal';
  status: CheckStatus;
  latencyMs: number;
  detail: string;
}

export interface CheckDefinition {
  id: string;
  label: string;
  group: CheckResult['group'];
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  /** What to do automatically the moment this check fails (zero-cost, safe ops). */
  remedy?: 'restart_voice_service' | 'db_push' | 'env_guard';
  run: () => Promise<{ status: CheckStatus; detail: string }>;
}

const BASE = process.env.INTERNAL_API_BASE || 'http://127.0.0.1:3000';
const VOICE_URL = 'http://127.0.0.1:3031/health';

async function timedFetch(
  url: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<{ ok: boolean; status: number; body: string; latencyMs: number; error?: string }> {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { ...init, signal: controller.signal });
    clearTimeout(timer);
    let body = '';
    try {
      body = (await res.text()).slice(0, 300);
    } catch { /* body read issue is fine */ }
    return { ok: res.ok, status: res.status, body, latencyMs: Date.now() - started };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      body: '',
      latencyMs: Date.now() - started,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export const CHECKS: CheckDefinition[] = [
  // ── Infrastructure ─────────────────────────────────────────
  {
    id: 'server_http',
    label: 'Web server responding',
    group: 'infrastructure',
    severity: 'CRITICAL',
    run: async () => {
      const r = await timedFetch(`${BASE}/`);
      if (!r.ok) return { status: 'FAIL', detail: `GET / -> ${r.status || 'no response'} ${r.error || ''}` };
      return { status: r.latencyMs > 6000 ? 'WARN' : 'PASS', detail: `GET / -> ${r.status} in ${r.latencyMs}ms` };
    },
  },
  {
    id: 'database',
    label: 'Database (SQLite/Prisma) reachable + schema current',
    group: 'infrastructure',
    severity: 'CRITICAL',
    remedy: 'db_push',
    run: async () => {
      const started = Date.now();
      try {
        await prisma.$queryRaw`SELECT 1`;
        // Detects schema drift too: a missing/broken model throws here.
        const issues = await prisma.systemIssue.count();
        const chats = await prisma.publicChatSession.count();
        const ms = Date.now() - started;
        return { status: ms > 3000 ? 'WARN' : 'PASS', detail: `Prisma OK (${ms}ms) — systemIssue count ${issues}, chat sessions ${chats}` };
      } catch (e) {
        return { status: 'FAIL', detail: `Prisma failed: ${e instanceof Error ? e.message.slice(0, 220) : String(e)}` };
      }
    },
  },
  {
    id: 'supabase',
    label: 'Supabase (platform data) reachable',
    group: 'infrastructure',
    severity: 'HIGH',
    run: async () => {
      const started = Date.now();
      try {
        const { error } = await supabaseAdmin.from('users').select('id').limit(1);
        const ms = Date.now() - started;
        if (error) return { status: 'FAIL', detail: `Supabase query error: ${error.message.slice(0, 220)}` };
        return { status: ms > 4000 ? 'WARN' : 'PASS', detail: `Supabase OK (${ms}ms)` };
      } catch (e) {
        return { status: 'FAIL', detail: `Supabase unreachable: ${e instanceof Error ? e.message.slice(0, 220) : String(e)}` };
      }
    },
  },
  {
    id: 'env_integrity',
    label: 'Environment variables present (secrets intact)',
    group: 'infrastructure',
    severity: 'CRITICAL',
    remedy: 'env_guard',
    run: async () => {
      const required = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'JWT_SECRET', 'ADMIN_SECRET', 'DATABASE_URL'];
      const missing = required.filter((k) => {
        const v = process.env[k];
        return !v || String(v).length < 10;
      });
      if (missing.length > 0) {
        return { status: 'FAIL', detail: `Missing/empty env keys: ${missing.join(', ')}` };
      }
      return { status: 'PASS', detail: `All ${required.length} critical env keys present` };
    },
  },

  // ── Product routes (what visitors and users touch) ─────────
  {
    id: 'public_page',
    label: 'Public site loads (landing page)',
    group: 'product',
    severity: 'CRITICAL',
    run: async () => {
      const r = await timedFetch(`${BASE}/`);
      if (!r.ok) return { status: 'FAIL', detail: `Landing page -> ${r.status || 'no response'} ${r.error || ''}` };
      const looksRight = r.body.includes('html') || r.body.length > 50;
      if (!looksRight) return { status: 'FAIL', detail: `Landing page returned suspicious body: ${r.body.slice(0, 120)}` };
      return { status: 'PASS', detail: `Landing page 200 in ${r.latencyMs}ms` };
    },
  },
  {
    id: 'pg_directory',
    label: 'PG directory API (tenant search)',
    group: 'product',
    severity: 'HIGH',
    run: async () => {
      const r = await timedFetch(`${BASE}/api/pgs?limit=1`);
      if (r.status === 200) return { status: 'PASS', detail: `/api/pgs 200 in ${r.latencyMs}ms` };
      return { status: 'FAIL', detail: `/api/pgs -> ${r.status} ${r.body.slice(0, 160)}` };
    },
  },
  {
    id: 'public_assistant',
    label: 'Public assistant API (visitor chat + lead capture)',
    group: 'product',
    severity: 'HIGH',
    run: async () => {
      // Empty body must produce a fast 400 — proves the route compiles and
      // answers without spending a single LLM token.
      const r = await timedFetch(`${BASE}/api/public-assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (r.status === 400) return { status: 'PASS', detail: `public assistant route alive (validation 400 in ${r.latencyMs}ms)` };
      if (r.status === 429) return { status: 'WARN', detail: 'public assistant rate-limited (may be traffic or a stuck loop)' };
      return { status: 'FAIL', detail: `public assistant -> ${r.status} ${r.body.slice(0, 160)}` };
    },
  },
  {
    id: 'chat_support',
    label: 'AI chat support API (tenant/owner assistant)',
    group: 'product',
    severity: 'MEDIUM',
    run: async () => {
      const r = await timedFetch(`${BASE}/api/ai-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      // 401 (no session) / 400 (validation) both prove the route is alive.
      if ([400, 401, 403].includes(r.status)) return { status: 'PASS', detail: `ai-chat route alive (${r.status} in ${r.latencyMs}ms)` };
      return { status: 'FAIL', detail: `ai-chat -> ${r.status} ${r.body.slice(0, 160)}` };
    },
  },
  {
    id: 'leads_flow',
    label: 'Visitor leads storage (sales pipeline)',
    group: 'product',
    severity: 'MEDIUM',
    run: async () => {
      const started = Date.now();
      try {
        const leads = await prisma.visitorLead.count();
        return { status: 'PASS', detail: `leads table OK (${Date.now() - started}ms) — ${leads} leads captured so far` };
      } catch (e) {
        return { status: 'FAIL', detail: `leads storage broken: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}` };
      }
    },
  },

  // ── Internal tools ─────────────────────────────────────────
  {
    id: 'admin_login_page',
    label: 'Admin login page (Company OS entrance)',
    group: 'internal',
    severity: 'MEDIUM',
    run: async () => {
      const r = await timedFetch(`${BASE}/?view=ADMIN_LOGIN`);
      if (r.ok) return { status: 'PASS', detail: `admin login page 200 in ${r.latencyMs}ms` };
      return { status: 'FAIL', detail: `admin login page -> ${r.status} ${r.error || r.body.slice(0, 120)}` };
    },
  },
  {
    id: 'voice_service',
    label: 'Voice service (talking mode, South Indian voice)',
    group: 'internal',
    severity: 'MEDIUM',
    remedy: 'restart_voice_service',
    run: async () => {
      const r = await timedFetch(VOICE_URL, undefined, 4000);
      if (r.ok) return { status: 'PASS', detail: `voice service healthy (${r.latencyMs}ms)` };
      return { status: 'FAIL', detail: `voice service -> ${r.status || 'no response'} ${r.error || r.body.slice(0, 120)}` };
    },
  },
  {
    id: 'api_health_endpoint',
    label: 'Health endpoint (/api/health)',
    group: 'internal',
    severity: 'LOW',
    run: async () => {
      const r = await timedFetch(`${BASE}/api/health`);
      if (r.ok) return { status: 'PASS', detail: `/api/health 200 in ${r.latencyMs}ms` };
      return { status: 'FAIL', detail: `/api/health -> ${r.status} ${r.body.slice(0, 160)}` };
    },
  },
];

/** Run every check; one broken check never blocks the others. */
export async function runChecks(): Promise<CheckResult[]> {
  const results = await Promise.all(
    CHECKS.map(async (c): Promise<CheckResult> => {
      try {
        const out = await c.run();
        return { id: c.id, label: c.label, group: c.group, status: out.status, latencyMs: 0, detail: out.detail };
      } catch (e) {
        return {
          id: c.id,
          label: c.label,
          group: c.group,
          status: 'FAIL',
          latencyMs: 0,
          detail: `check crashed: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}`,
        };
      }
    })
  );
  return results;
}

export function checkById(id: string): CheckDefinition | undefined {
  return CHECKS.find((c) => c.id === id);
}

export function overallStatus(results: CheckResult[]): 'HEALTHY' | 'DEGRADED' | 'CRITICAL' {
  const failing = results.filter((r) => r.status === 'FAIL');
  if (failing.length === 0) return 'HEALTHY';
  const criticalIds = CHECKS.filter((c) => c.severity === 'CRITICAL').map((c) => c.id);
  if (failing.some((f) => criticalIds.includes(f.id))) return 'CRITICAL';
  return 'DEGRADED';
}
