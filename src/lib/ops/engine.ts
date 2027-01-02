/**
 * StayEg OS — Autonomous Tech Team: COORDINATION ENGINE
 * =====================================================
 * The loop that makes the platform self-healing, like a real tech team:
 *
 *   1. DETECT    — run every health check (backend, frontend, database,
 *                  AI services, integrations). Real probes, zero cost.
 *   2. TRIAGE    — a failing check opens/updates a SystemIssue (one open
 *                  issue per check) and pings the tech team.
 *   3. FIX       — if the founder's Auto-Fix switch is ON, run the safe
 *                  built-in remedy for that failure class (restart voice
 *                  service, re-sync DB schema, repair env), then re-verify.
 *   4. DIAGNOSE  — anything still broken goes to the CTO agent: root cause
 *                  + fix plan + which teammate executes it (bug hunter ->
 *                  backend/devjunior -> QA). Recurring/unknown problems get
 *                  web research attached ("get support and learn").
 *   5. PATCH     — for trivially verifiable mistakes the CTO may attach an
 *                  exact find/replace patch. It is applied ONLY with:
 *                  backup -> single exact match -> lint -> re-verify ->
 *                  auto-rollback on any failure. Circuit-breaker capped.
 *   6. COORDINATE— every step is written to the issue work log and mirrored
 *                  on the AI Team task board so the whole company can see
 *                  who did what. Resolution is decided by a re-run of the
 *                  REAL check (QA), never by the agent's own claim.
 */

import { opsDb as prisma } from '@/lib/ops/store';
import { prisma as aiStore } from '@/lib/ai-team/store';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { runChecks, checkById, overallStatus, type CheckResult, type CheckDefinition } from '@/lib/ops/checks';
import { llmChatComplete, llmWebSearch } from '@/lib/ai/llm';
import { getAgentAccess } from '@/lib/admin-access';
import { getAgent } from '@/lib/ai-team/agents';

export const maxDuration = 120;

const PROJECT_ROOT = '/home/z/my-project';
const BACKUP_DIR = path.join(PROJECT_ROOT, '.ops-backups');
const LOG_DIR = path.join(PROJECT_ROOT, 'dev.log');
const RELIABILITY_PROJECT_NAME = 'Platform Reliability';
const MIN_TICK_INTERVAL_MS = 45_000;
const MAX_PATCHES_PER_HOUR = 3;
/** Never let the patch agent touch security-critical code without the founder. */
const NO_PATCH_FILES = [
  'src/lib/admin-access.ts',
  'src/lib/api-auth.ts',
  'src/lib/jwt.ts',
  'src/lib/supabase-auth.ts',
  'src/middleware.ts',
];

interface WorkLogEntry {
  at: string;
  agent: string;
  action: string;
  result: string;
}

interface PatchSpec {
  file: string;
  find: string;
  replace: string;
}

interface Diagnosis {
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  summary: string;
  rootCause: string;
  fixPlan: string;
  assignee: string;
  safeFix: boolean;
  patch: PatchSpec | null;
}

// ── Small helpers ───────────────────────────────────────────

const agentName = (id: string): string => {
  try {
    return getAgent(id)?.name || id;
  } catch {
    return id;
  }
};

function nowIso(): string {
  return new Date().toISOString();
}

export async function appendWorkLog(issueId: string, agent: string, action: string, result: string): Promise<void> {
  const issue = await prisma.systemIssue.findUnique({ where: { id: issueId } }).catch(() => null);
  if (!issue) return;
  let log: WorkLogEntry[] = [];
  try {
    log = JSON.parse(issue.workLog || '[]') as WorkLogEntry[];
  } catch { /* start fresh */ }
  log.push({ at: nowIso(), agent, action: action.slice(0, 400), result: result.slice(0, 400) });
  await prisma.systemIssue.update({
    where: { id: issueId },
    data: { workLog: JSON.stringify(log.slice(-40)) },
  }).catch(() => null);
}

async function appendFixAction(issueId: string, action: string, result: string): Promise<void> {
  const issue = await prisma.systemIssue.findUnique({ where: { id: issueId } }).catch(() => null);
  if (!issue) return;
  let actions: Array<{ at: string; action: string; result: string }> = [];
  try {
    actions = JSON.parse(issue.fixActions || '[]');
  } catch { /* start fresh */ }
  actions.push({ at: nowIso(), action: action.slice(0, 300), result: result.slice(0, 300) });
  await prisma.systemIssue.update({
    where: { id: issueId },
    data: { fixActions: JSON.stringify(actions.slice(-20)) },
  }).catch(() => null);
}

function runCmd(cmd: string, args: string[], timeoutMs: number): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd: PROJECT_ROOT, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      const output = `${String(stdout || '').slice(0, 500)}\n${String(stderr || '').slice(0, 500)}`.trim();
      resolve({ ok: !err, output: output || (err ? String(err.message).slice(0, 300) : 'done') });
    });
  });
}

async function tailServerLog(lines = 25): Promise<string> {
  try {
    const raw = await fs.readFile(LOG_DIR, 'utf8');
    return raw.split('\n').slice(-lines).join('\n').slice(-2500);
  } catch {
    return '(dev.log not readable)';
  }
}

async function runSingleCheck(checkId: string): Promise<CheckResult | null> {
  const def = checkById(checkId);
  if (!def) return null;
  try {
    const out = await def.run();
    return { id: def.id, label: def.label, group: def.group, status: out.status, latencyMs: 0, detail: out.detail };
  } catch (e) {
    return {
      id: def.id, label: def.label, group: def.group, status: 'FAIL', latencyMs: 0,
      detail: `check crashed: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}`,
    };
  }
}

// ── Built-in remedies (safe, instant, zero cost) ────────────

async function applyRemedy(kind: NonNullable<CheckDefinition['remedy']>): Promise<{ ok: boolean; output: string }> {
  switch (kind) {
    case 'restart_voice_service':
      return runCmd('bash', ['scripts/ensure-voice-service.sh'], 30_000);
    case 'db_push':
      return runCmd('bun', ['run', 'db:push'], 90_000);
    case 'env_guard':
      return runCmd('bash', ['scripts/env-guard.sh'], 30_000);
  }
}

// ── CTO diagnosis (the team lead understands the problem) ───

const DIAGNOSIS_PROMPT = `You are the CTO of StayEg leading a small autonomous tech team (bug hunter, backend engineer, junior developer, QA). A platform health check failed and the automatic remedies did not fix it.

Reply with PURE JSON only (no markdown fences, no commentary):
{
  "severity": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL",
  "summary": "one line for the founder",
  "rootCause": "your best technical analysis of WHY this failed, based on the evidence",
  "fixPlan": "2-4 concrete steps your team will take",
  "assignee": "bughunter" | "backend" | "devjunior" | "qa" | "cto",
  "safeFix": false,
  "patch": null
}

ONLY set "safeFix": true when ALL of these hold:
- the problem is a small, exact, verifiable mistake (a typo, wrong import path, missing await, wrong variable or env name, obvious syntax slip);
- you are certain of the exact current text in the file;
- the fix is a precise find/replace of a UNIQUE string;
- the file is NOT one of: src/lib/admin-access.ts, src/lib/api-auth.ts, src/lib/jwt.ts, src/lib/supabase-auth.ts, src/middleware.ts, any auth code.
When safeFix is true, provide patch: { "file": "src/...", "find": "exact current text", "replace": "corrected text" }.
Never invent file contents you have not seen. If unsure, safeFix stays false and the fixPlan explains what a human-approved change needs.`;

function parseDiagnosis(raw: string): Diagnosis | null {
  const cleaned = raw.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const d = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    const patchRaw = d.patch as Record<string, unknown> | null;
    const patch: PatchSpec | null =
      patchRaw && typeof patchRaw.file === 'string' && typeof patchRaw.find === 'string' && typeof patchRaw.replace === 'string'
        ? { file: String(patchRaw.file), find: String(patchRaw.find), replace: String(patchRaw.replace) }
        : null;
    const severity = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(d.severity))
      ? (String(d.severity) as Diagnosis['severity'])
      : 'MEDIUM';
    return {
      severity,
      summary: String(d.summary || '').slice(0, 300),
      rootCause: String(d.rootCause || '').slice(0, 1200),
      fixPlan: String(d.fixPlan || '').slice(0, 1200),
      assignee: ['bughunter', 'backend', 'devjunior', 'qa', 'cto'].includes(String(d.assignee)) ? String(d.assignee) : 'backend',
      safeFix: d.safeFix === true && !!patch,
      patch,
    };
  } catch {
    return null;
  }
}

async function researchResources(query: string): Promise<Array<{ title: string; url: string; snippet: string }>> {
  try {
    const results = await llmWebSearch(query.slice(0, 200), 365);
    return results.slice(0, 3).map((r) => ({ title: r.title, url: r.url, snippet: String(r.snippet || '').slice(0, 200) }));
  } catch {
    return [];
  }
}

// ── Safe patch applier (backup -> apply -> verify -> rollback) ──

let patchTimestamps: number[] = [];

function patchBudgetLeft(): number {
  const cutoff = Date.now() - 3600_000;
  patchTimestamps = patchTimestamps.filter((t) => t > cutoff);
  return MAX_PATCHES_PER_HOUR - patchTimestamps.length;
}

async function applyPatch(patch: PatchSpec): Promise<{ ok: boolean; message: string }> {
  const filePath = path.join(PROJECT_ROOT, patch.file);
  if (!patch.file.startsWith('src/') || patch.file.includes('..')) {
    return { ok: false, message: `Refused: patch path outside src/ (${patch.file})` };
  }
  if (NO_PATCH_FILES.includes(patch.file)) {
    return { ok: false, message: `Refused: ${patch.file} is founder-protected code` };
  }
  if (patchBudgetLeft() <= 0) {
    return { ok: false, message: 'Patch circuit-breaker: 3 auto-patches/hour reached, waiting for the next window' };
  }

  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch {
    return { ok: false, message: `Refused: file not found (${patch.file})` };
  }

  const occurrences = content.split(patch.find).length - 1;
  if (occurrences !== 1) {
    return { ok: false, message: `Refused: find-string matches ${occurrences} times (need exactly 1) in ${patch.file}` };
  }

  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const backupPath = path.join(BACKUP_DIR, `${Date.now()}-${path.basename(patch.file)}`);
  await fs.writeFile(backupPath, content, 'utf8');

  const patched = content.replace(patch.find, patch.replace);
  await fs.writeFile(filePath, patched, 'utf8');
  patchTimestamps.push(Date.now());

  const lint = await runCmd('bunx', ['eslint', patch.file, '--quiet'], 60_000);
  if (!lint.ok) {
    await fs.writeFile(filePath, content, 'utf8'); // rollback
    return { ok: false, message: `PATCH ROLLED BACK (lint failed): ${lint.output.slice(0, 200)} (backup: ${path.basename(backupPath)})` };
  }

  return { ok: true, message: `Patch applied to ${patch.file} (lint clean, backup: ${path.basename(backupPath)})` };
}

// ── Task board coordination ─────────────────────────────────

async function ensureReliabilityProjectId(): Promise<string | null> {
  try {
    const existing = await aiStore.aiProject.findFirst({ where: { name: RELIABILITY_PROJECT_NAME } });
    if (existing) return existing.id;
    const created = await aiStore.aiProject.create({
      data: {
        name: RELIABILITY_PROJECT_NAME,
        description: 'Autonomous tech team: platform health issues found by the monitor loop, fixed and verified by the agents.',
        status: 'ACTIVE',
        priority: 'HIGH',
        leadAgent: 'cto',
        createdBy: 'ops-engine',
      },
    });
    return created.id;
  } catch {
    return null;
  }
}

async function mirrorTaskOnBoard(issueId: string, title: string, plan: string, assignee: string): Promise<void> {
  const projectId = await ensureReliabilityProjectId();
  await aiStore.aiProjectTask.create({
    data: {
      projectId,
      title: `[${issueId.slice(-6)}] ${title}`.slice(0, 180),
      details: plan.slice(0, 1800),
      assignee,
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      createdBy: 'ops-engine',
    },
  }).catch(() => null);
}

async function updateBoardTask(issueId: string, status: 'DONE' | 'BLOCKED', result: string): Promise<void> {
  try {
    const task = await aiStore.aiProjectTask.findFirst({
      where: { title: { contains: issueId.slice(-6) } },
      orderBy: [{ createdAt: 'desc' }],
    });
    if (!task) return;
    await aiStore.aiProjectTask.update({
      where: { id: task.id },
      data: { status, workLog: result.slice(0, 1500) },
    });
  } catch { /* board is best-effort */ }
}

// ── The tick loop ───────────────────────────────────────────

interface TickSummary {
  ran: boolean;
  reason?: string;
  status?: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  failing?: string[];
  fixed?: string[];
  openIssues?: number;
}

let _running = false;
let _lastTickAt = 0;

export async function tick(trigger: 'scheduler' | 'manual' | 'after_fix' = 'scheduler', force = false): Promise<TickSummary> {
  if (_running) return { ran: false, reason: 'a tick is already running' };
  if (!force && Date.now() - _lastTickAt < MIN_TICK_INTERVAL_MS) {
    return { ran: false, reason: `last run was ${Math.round((Date.now() - _lastTickAt) / 1000)}s ago` };
  }
  _running = true;
  const startedAt = Date.now();
  let fixed: string[] = [];

  try {
    _lastTickAt = Date.now();
    const access = await getAgentAccess();
    const autoFixOn = access.master && access.ops_autofix !== false;

    // 1) DETECT
    const results = await runChecks();
    const failing = results.filter((r) => r.status === 'FAIL');
    const status = overallStatus(results);

    // 2) TRIAGE — sync SystemIssue rows with reality
    for (const result of results) {
      const def = checkById(result.id);
      if (!def) continue;
      const existing = await prisma.systemIssue.findUnique({ where: { checkId: result.id } }).catch(() => null);

      if (result.status === 'FAIL') {
        if (!existing) {
          await prisma.systemIssue.create({
            data: {
              checkId: result.id,
              title: `${def.label} — failing`,
              severity: def.severity,
              status: 'OPEN',
              detail: result.detail,
            },
          });
          await appendWorkLog((await prisma.systemIssue.findUnique({ where: { checkId: result.id } }))?.id || '', 'Bug Hunter', `Detected failure: ${def.label}`, result.detail);
        } else if (['RESOLVED', 'FAILED'].includes(existing.status)) {
          // The problem came back — reopen the same tracker with a new attempt.
          await prisma.systemIssue.update({
            where: { id: existing.id },
            data: { status: 'OPEN', detail: result.detail, severity: def.severity, resolvedAt: null, resolvedBy: '', attempts: existing.attempts + 1, patchApplied: '' },
          });
          await appendWorkLog(existing.id, 'Bug Hunter', 'Issue re-appeared after previous resolution, reopened', result.detail);
        } else {
          await prisma.systemIssue.update({
            where: { id: existing.id },
            data: { detail: result.detail },
          });
        }
      } else if (result.status === 'PASS' && existing && !['RESOLVED', 'FAILED'].includes(existing.status)) {
        await prisma.systemIssue.update({
          where: { id: existing.id },
          data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: 'auto-verified' },
        });
        await appendWorkLog(existing.id, 'QA', 'Re-ran the real check — now passing, verified resolved', result.detail);
        await updateBoardTask(existing.id, 'DONE', `QA verified: ${result.detail}`);
      }
    }

    // 3) FIX — handle every OPEN issue
    const openIssues = await prisma.systemIssue.findMany({ where: { status: { in: ['OPEN', 'DIAGNOSING', 'FIXING'] } } });
    for (const issue of openIssues) {
      const def = checkById(issue.checkId);
      if (!def) continue;

      // 3a. Built-in remedy (instant, safe operations)
      if (autoFixOn && def.remedy) {
        await prisma.systemIssue.update({ where: { id: issue.id }, data: { status: 'FIXING' } });
        const remedyAgent = def.remedy === 'restart_voice_service' ? 'backend' : def.remedy === 'db_push' ? 'data' : 'cto';
        await appendWorkLog(issue.id, remedyAgent, `Running built-in remedy: ${def.remedy}`, 'started');
        const remedy = await applyRemedy(def.remedy);
        await appendFixAction(issue.id, def.remedy, remedy.ok ? `ok: ${remedy.output.slice(0, 200)}` : `failed: ${remedy.output.slice(0, 200)}`);
        await appendWorkLog(issue.id, remedyAgent, `Remedy ${def.remedy} finished`, remedy.ok ? 'done' : 'failed');

        // 3b. Verify with the REAL check (QA never trusts claims)
        await new Promise((r) => setTimeout(r, def.remedy === 'restart_voice_service' ? 3000 : 500));
        const recheck = await runSingleCheck(def.id);
        if (recheck && recheck.status === 'PASS') {
          await prisma.systemIssue.update({
            where: { id: issue.id },
            data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: 'auto', detail: recheck.detail },
          });
          await appendWorkLog(issue.id, 'QA', `Verified after remedy — check now passes`, recheck.detail);
          fixed.push(def.id);
          continue;
        }
        await appendWorkLog(issue.id, 'QA', 'Re-check still failing after remedy — escalating to CTO diagnosis', recheck?.detail || 'no result');
      }

      // 3c. CTO diagnosis (one brain pass per attempt, not per tick)
      if (issue.status === 'OPEN' || (!issue.diagnosis && issue.status === 'FIXING')) {
        await prisma.systemIssue.update({ where: { id: issue.id }, data: { status: 'DIAGNOSING' } });
        await appendWorkLog(issue.id, 'cto', 'Analysing the failure (logs + evidence)', 'in progress');
        const logTail = await tailServerLog();
        let raw = '';
        try {
          raw = await llmChatComplete([
            { role: 'system', content: DIAGNOSIS_PROMPT },
            {
              role: 'user',
              content:
                `CHECK: ${def.id} — ${def.label} (severity ${def.severity})\n` +
                `FAILURE DETAIL: ${issue.detail}\n` +
                `ATTEMPTS SO FAR: ${issue.attempts}\n` +
                `BUILT-IN REMEDY: ${def.remedy || 'none'}\n` +
                `RECENT SERVER LOG:\n${logTail}`,
            },
          ]);
        } catch (e) {
          raw = '';
          await appendWorkLog(issue.id, 'cto', 'Diagnosis brain unavailable right now', e instanceof Error ? e.message.slice(0, 150) : 'error');
        }
        const diagnosis = raw ? parseDiagnosis(raw) : null;
        if (diagnosis) {
          await prisma.systemIssue.update({
            where: { id: issue.id },
            data: {
              diagnosis: diagnosis.rootCause,
              fixPlan: diagnosis.fixPlan,
              severity: diagnosis.severity,
              assignedAgent: diagnosis.assignee,
              status: 'FIXING',
            },
          });
          await appendWorkLog(issue.id, 'cto', `Diagnosis: ${diagnosis.summary}`, diagnosis.rootCause.slice(0, 300));
          await appendWorkLog(issue.id, diagnosis.assignee, `Assigned: ${agentName(diagnosis.assignee)} takes the fix plan`, diagnosis.fixPlan.slice(0, 300));
          await mirrorTaskOnBoard(issue.id, diagnosis.summary || `${def.label} failing`, diagnosis.fixPlan, diagnosis.assignee);

          // 3d. Learn from the outside when the team has seen this before
          if (issue.attempts >= 1 || diagnosis.safeFix === false) {
            const resources = await researchResources(`${def.label} ${diagnosis.rootCause}`.slice(0, 150));
            if (resources.length > 0) {
              await appendWorkLog(
                issue.id,
                'toolscout',
                'Research to support the fix',
                resources.map((r) => `${r.title} — ${r.url}`).join(' | ').slice(0, 400)
              );
            }
          }

          // 3e. Safe patch (guarded, verified, auto-rollback)
          if (autoFixOn && diagnosis.safeFix && diagnosis.patch) {
            await appendWorkLog(issue.id, diagnosis.assignee, `Applying verified patch to ${diagnosis.patch.file}`, 'started');
            const patchResult = await applyPatch(diagnosis.patch);
            await appendFixAction(issue.id, 'code_patch', patchResult.message);
            await appendWorkLog(issue.id, diagnosis.assignee, 'Patch result', patchResult.message.slice(0, 300));

            if (patchResult.ok) {
              await prisma.systemIssue.update({ where: { id: issue.id }, data: { patchApplied: diagnosis.patch.file } });
              await new Promise((r) => setTimeout(r, 1500)); // let the dev server recompile
              const verify = await runSingleCheck(def.id);
              if (verify && verify.status === 'PASS') {
                await prisma.systemIssue.update({
                  where: { id: issue.id },
                  data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: diagnosis.assignee, detail: verify.detail },
                });
                await appendWorkLog(issue.id, 'QA', 'Patch verified with the real check — resolved', verify.detail);
                await updateBoardTask(issue.id, 'DONE', `QA verified after patch: ${verify.detail}`);
                fixed.push(def.id);
                continue;
              }
              // Patch did not fix it — roll back to the backup.
              if (diagnosis.patch.file.startsWith('src/')) {
                const backups = await fs.readdir(BACKUP_DIR).catch(() => [] as string[]);
                const latest = backups.filter((b) => b.endsWith(path.basename(diagnosis.patch!.file))).sort().pop();
                if (latest) {
                  const backupContent = await fs.readFile(path.join(BACKUP_DIR, latest), 'utf8');
                  await fs.writeFile(path.join(PROJECT_ROOT, diagnosis.patch.file), backupContent, 'utf8');
                  await prisma.systemIssue.update({ where: { id: issue.id }, data: { patchApplied: '' } });
                  await appendWorkLog(issue.id, 'QA', 'Patch did NOT fix the check — code rolled back from backup', verify?.detail || 'no result');
                }
              }
              await prisma.systemIssue.update({ where: { id: issue.id }, data: { status: 'FAILED' } });
              await updateBoardTask(issue.id, 'BLOCKED', `Auto-patch insufficient: ${verify?.detail || 'verification failed'}. Escalated for the founder.`);
            }
          } else if (!autoFixOn) {
            await appendWorkLog(issue.id, 'cto', 'Auto-fix switch is OFF — prepared the plan and task, waiting for the founder', '');
          }
        }
      }
    }

    // 4) Record the run (keep the last 60)
    await prisma.healthCheckRun.create({
      data: {
        status,
        results: JSON.stringify(results),
        issuesFound: failing.length,
        issuesFixed: fixed.length,
        durationMs: Date.now() - startedAt,
        trigger,
      },
    });
    const oldRuns = await prisma.healthCheckRun.findMany({ orderBy: { createdAt: 'desc' }, skip: 60, take: 200, select: { id: true } });
    if (oldRuns.length > 0) {
      await prisma.healthCheckRun.deleteMany({ where: { id: { in: oldRuns.map((r) => r.id) } } });
    }

    const openCount = await prisma.systemIssue.count({ where: { status: { in: ['OPEN', 'DIAGNOSING', 'FIXING'] } } });
    return {
      ran: true,
      status,
      failing: failing.map((f) => f.id),
      fixed,
      openIssues: openCount,
    };
  } catch (e) {
    console.error('ops tick error:', e);
    return { ran: false, reason: e instanceof Error ? e.message.slice(0, 200) : 'tick failed' };
  } finally {
    _running = false;
  }
}

/** Used by the status API — everything the dashboard needs in one call. */
export async function opsSnapshot() {
  const [lastRun, issues] = await Promise.all([
    prisma.healthCheckRun.findFirst({ orderBy: { createdAt: 'desc' } }),
    prisma.systemIssue.findMany({ orderBy: { updatedAt: 'desc' }, take: 50 }),
  ]);
  let results: Array<CheckResult & { severity: string }> = [];
  if (lastRun) {
    try {
      const parsed = JSON.parse(lastRun.results) as CheckResult[];
      results = parsed.map((r) => ({ ...r, severity: checkById(r.id)?.severity || 'LOW' }));
    } catch { /* keep empty */ }
  }
  const resolved = issues.filter((i) => i.status === 'RESOLVED').length;
  const open = issues.filter((i) => ['OPEN', 'DIAGNOSING', 'FIXING'].includes(i.status)).length;
  const autoFixed = issues.filter((i) => i.status === 'RESOLVED' && ['auto', 'auto-verified'].includes(i.resolvedBy)).length;
  return { lastRun, results, issues, counts: { open, resolved, autoFixed } };
}
