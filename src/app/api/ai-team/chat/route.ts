/**
 * POST /api/ai-team/chat — talk to the StayEg AI Agent Team.
 *
 * The team (12 agents) is defined in src/lib/ai-team/agents.ts. Each agent
 * has a whitelist of internal tools it may call through a JSON protocol
 * (same proven pattern as /api/ai-chat):
 *   {"tool":"<name>","args":{...}}  or  {"answer":"<final reply>"}
 *
 * Tools (server-side, zero cost):
 *   platform_stats     — live counts from Supabase (PGs, users, bookings, complaints)
 *   system_health      — pings /api/health + Supabase connectivity
 *   web_search         — built-in SDK web search (free) for research agents
 *   tasks_read/create/update — the shared AI Team task board (Prisma/SQLite)
 *   free_tools_catalog — Nova's curated free AI tools catalog
 *   sops_read — founder's standing orders addressed to this agent
 *   projects_read / project_create / project_update / project_task_* — StayEg OS project tree
 *   github_overview — recent commits of the StayEg repo (read-only)
 *
 * Auth: ADMIN JWT session ONLY, OR `x-internal-secret: ADMIN_SECRET`
 * header (used by the Telegram bridge mini-service on this machine only).
 * STAFF accounts are NOT allowed — the founder locked the Company OS to
 * the admin after an outsider chatted here as if she were the founder.
 *
 * Request:  { agentId, messages: [{role:'user'|'assistant',content}], language?: 'en'|'hi'|'te'|'kn'|'auto', channel?: 'web'|'telegram', mode?: 'voice' }
 * Response: { success:true, reply, agent: {id,name,role}, toolCalls?: string[] }
 *           or (HTTP 200, soft failure) { success:false, reply, fallback:true }
 */

import { NextRequest, NextResponse } from 'next/server';
import type { ChatMessage } from 'z-ai-web-dev-sdk';
import { requireSession } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getAgent, languageInstruction, AGENTS, type AgentToolName } from '@/lib/ai-team/agents';
import { freeToolsCatalogText } from '@/lib/ai-team/free-tools';
import { llmChatComplete, llmWebSearch } from '@/lib/ai/llm';
import { agentModuleGate } from '@/lib/admin-access';

// Allow long agent turns (tool loop) on serverless hosts like Vercel.
export const maxDuration = 60;

const BASE = process.env.INTERNAL_API_BASE || 'http://127.0.0.1:3000';
const MAX_ITERATIONS = 6;
const MAX_TOOL_CHARS = 6000;
const HISTORY_CAP = 20;

const FALLBACK_TEXT: Record<string, string> = {
  en: 'Sorry, I could not complete that right now. Please try again in a moment.',
  kn: 'ಕ್ಷಮಿಸಿ, ಈಗ ಇದನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
  te: 'క్షమించండి, ఇప్పుడు ఇది పూర్తి చేయడం సాధ్యం కాలేదు. కాసేపు ఆలోచించి మళ్లీ ప్రయత్నించండి.',
  hi: 'क्षमा कीजिए, अभी यह पूरा नहीं हो सका। कृपया थोड़ी देर बाद फिर कोशिश करें।',
};

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const TEAM_IDS = AGENTS.map((a) => a.id);

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const asArray = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const str = (v: unknown): string => (v == null ? '' : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ────────────────────────────────────────────────────────────
// Tools
// ────────────────────────────────────────────────────────────

interface ToolCtx {
  channel: 'web' | 'telegram';
  agentId: string;
  agentDept: string;
}

async function toolPlatformStats(): Promise<Record<string, unknown>> {
  const admin = supabaseAdmin;
  const count = async (table: string, col?: string, val?: string): Promise<number> => {
    try {
      let q = admin.from(table).select('*', { count: 'exact', head: true });
      if (col && val !== undefined) q = q.eq(col, val);
      const { count, error } = await q;
      if (error) return -1;
      return count ?? 0;
    } catch {
      return -1;
    }
  };
  const [pgsTotal, pgsApproved, pgsPending, usersTotal, tenants, owners, bookingsTotal, bookingsActive, complaintsOpen, complaintsTotal, reviewsTotal] = await Promise.all([
    count('pgs'), count('pgs', 'status', 'APPROVED'), count('pgs', 'status', 'PENDING'),
    count('users'), count('users', 'role', 'TENANT'), count('users', 'role', 'OWNER'),
    count('bookings'), count('bookings', 'status', 'ACTIVE'),
    count('complaints', 'status', 'OPEN'), count('complaints'),
    count('reviews'),
  ]);
  if (pgsTotal < 0 && usersTotal < 0) return { ok: false, error: 'Supabase unreachable from server (check env/network)' };
  return {
    ok: true,
    listings: { total: pgsTotal, approved: pgsApproved, pendingReview: pgsPending },
    users: { total: usersTotal, tenants, owners },
    bookings: { total: bookingsTotal, active: bookingsActive },
    complaints: { open: complaintsOpen, total: complaintsTotal },
    reviews: { total: reviewsTotal },
    note: 'Counts are live from Supabase (-1 means that single query failed).',
  };
}

async function toolSystemHealth(): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${BASE}/api/health`, { cache: 'no-store' });
    const body = asRecord(await res.json().catch(() => ({})));
    const dbProbe = await supabaseAdmin.from('pgs').select('*', { count: 'exact', head: true });
    return {
      ok: true,
      appHealth: { status: res.status, version: str(body.version), reported: str(body.status) },
      supabase: { reachable: !dbProbe.error, error: dbProbe.error ? str(dbProbe.error.message) : null },
      checkedAt: new Date().toISOString(),
    };
  } catch (e) {
    return { ok: false, error: `health check failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolWebSearch(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const query = str(args.query).trim();
  if (!query) return { ok: false, error: 'query is required' };
  try {
    const recency = num(args.recency_days) > 0 ? num(args.recency_days) : undefined;
    const items = await llmWebSearch(query, recency);
    return {
      ok: true,
      query,
      results: items.map((r) => ({
        title: r.title, url: r.url, snippet: r.snippet, date: r.date, source: r.source,
      })),
      note: items.length === 0 ? 'No results found — answer from your own knowledge instead.' : undefined,
    };
  } catch (e) {
    return { ok: false, error: `web_search failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolTasksRead(): Promise<Record<string, unknown>> {
  try {
    const tasks = await prisma.aiTeamTask.findMany({ orderBy: [{ createdAt: 'desc' }], take: 30 });
    return {
      ok: true,
      count: tasks.length,
      tasks: tasks.map((t) => ({
        id: t.id, title: t.title, assignee: t.assignee, priority: t.priority,
        status: t.status, dueDate: t.dueDate || 'none', createdBy: t.createdBy,
        details: t.details.slice(0, 200),
      })),
    };
  } catch (e) {
    return { ok: false, error: `task board read failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

/**
 * Accepts a real team id ("qa") OR a human name ("Arjun", "Arjun Patel").
 * Models keep sending names; rejecting them made agents claim work they
 * could not finish. Resolve generously.
 */
function resolveAssignee(raw: string): string | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (TEAM_IDS.includes(v)) return v;
  const hit = AGENTS.find((a) =>
    a.id === v ||
    a.name.toLowerCase() === v ||
    a.name.toLowerCase().split(/\s+/)[0] === v ||
    a.name.toLowerCase().split(/\s+/).slice(-1)[0] === v,
  );
  return hit ? hit.id : null;
}

async function toolTasksCreate(args: Record<string, unknown>, createdBy: string): Promise<Record<string, unknown>> {
  const title = str(args.title).trim();
  if (!title) return { ok: false, error: 'title is required' };
  const rawAssignee = str(args.assignee).trim();
  const resolved = resolveAssignee(rawAssignee);
  const assignee = resolved || 'captain';
  const warning = rawAssignee && !resolved ? `assignee "${rawAssignee}" is not on the team — task assigned to Captain Aarya instead.` : undefined;
  const priority = PRIORITIES.includes(str(args.priority).toUpperCase()) ? str(args.priority).toUpperCase() : 'MEDIUM';
  try {
    const task = await prisma.aiTeamTask.create({
      data: {
        title: title.slice(0, 300),
        details: str(args.details).slice(0, 4000),
        assignee,
        priority,
        status: 'TODO',
        dueDate: str(args.dueDate).slice(0, 40) || null,
        createdBy,
      },
    });
    return { ok: true, created: { id: task.id, title: task.title, assignee: task.assignee, priority: task.priority, dueDate: task.dueDate || 'none' }, ...(warning ? { warning } : {}) };
  } catch (e) {
    return { ok: false, error: `task create failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolTasksUpdate(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = str(args.id);
  const titleMatch = str(args.title_match).trim().toLowerCase();
  const data: Record<string, string | null> = {};
  if (str(args.status)) {
    const st = str(args.status).toUpperCase();
    if (!['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'].includes(st)) return { ok: false, error: 'status must be TODO, IN_PROGRESS, BLOCKED or DONE' };
    data.status = st;
  }
  if (str(args.priority)) {
    const p = str(args.priority).toUpperCase();
    if (!PRIORITIES.includes(p)) return { ok: false, error: `priority must be one of ${PRIORITIES.join(', ')}` };
    data.priority = p;
  }
  if (str(args.assignee)) {
    const a = str(args.assignee).toLowerCase();
    if (!TEAM_IDS.includes(a)) return { ok: false, error: `assignee must be a real team id: ${TEAM_IDS.join(', ')}` };
    data.assignee = a;
  }
  if (args.dueDate !== undefined) data.dueDate = str(args.dueDate).slice(0, 40) || null;
  if (Object.keys(data).length === 0) return { ok: false, error: 'nothing to update (pass status, priority, assignee or dueDate)' };

  try {
    let target = id
      ? await prisma.aiTeamTask.findUnique({ where: { id } })
      : titleMatch
        ? await prisma.aiTeamTask.findFirst({ where: { title: { contains: titleMatch } }, orderBy: { createdAt: 'desc' } })
        : null;
    if (!target) return { ok: false, error: 'task not found — call tasks_read first to get real ids/titles' };
    const updated = await prisma.aiTeamTask.update({ where: { id: target.id }, data });
    return { ok: true, updated: { id: updated.id, title: updated.title, status: updated.status, assignee: updated.assignee, priority: updated.priority } };
  } catch (e) {
    return { ok: false, error: `task update failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}


// ── StayEg OS tools: SOPs, projects, GitHub ──────────────────

const SOP_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

async function toolSopsRead(agentId: string, agentDept: string): Promise<Record<string, unknown>> {
  try {
    const sops = await prisma.agentSop.findMany({
      where: { status: 'ACTIVE', OR: [{ agentId }, { dept: agentDept }, { dept: 'ALL' }] },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      take: 12,
    });
    return {
      ok: true,
      count: sops.length,
      sops: sops.map((x) => ({
        id: x.id, title: x.title, priority: x.priority, dept: x.dept, agentId: x.agentId || 'ALL',
        version: x.version, content: x.content.slice(0, 1200),
      })),
      note: 'These are the founder\'s standing orders that apply to you. Follow them in every answer.',
    };
  } catch (e) {
    return { ok: false, error: `sops read failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];
const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED'];

async function toolProjectsRead(): Promise<Record<string, unknown>> {
  try {
    const [projects, tasks] = await Promise.all([
      prisma.aiProject.findMany({ orderBy: [{ createdAt: 'desc' }], take: 40 }),
      prisma.aiProjectTask.findMany({ orderBy: [{ updatedAt: 'desc' }], take: 120 }),
    ]);
    const byProject = new Map<string, Record<string, unknown>[]>();
    for (const t of tasks) {
      const key = t.projectId || 'none';
      if (!byProject.has(key)) byProject.set(key, []);
      byProject.get(key)!.push({
        id: t.id, title: t.title, assignee: t.assignee || 'unassigned', status: t.status,
        priority: t.priority, dueDate: t.dueDate || 'none', workLog: t.workLog.slice(0, 150),
      });
    }
    return {
      ok: true,
      projects: projects.map((p) => ({
        id: p.id, name: p.name, status: p.status, priority: p.priority, progress: p.progress,
        parentId: p.parentId || null, leadAgent: p.leadAgent || 'none', dueDate: p.dueDate || 'none',
        description: p.description.slice(0, 200),
        tasks: byProject.get(p.id) || [],
      })),
    };
  } catch (e) {
    return { ok: false, error: `projects read failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolProjectCreate(args: Record<string, unknown>, createdBy: string): Promise<Record<string, unknown>> {
  const name = str(args.name).trim();
  if (!name) return { ok: false, error: 'name is required' };
  const parentId = str(args.parentId).trim() || null;
  if (parentId) {
    const parent = await prisma.aiProject.findUnique({ where: { id: parentId } }).catch(() => null);
    if (!parent) return { ok: false, error: 'parentId not found — call projects_read first' };
  }
  const leadAgent = str(args.leadAgent).trim().toLowerCase() || null;
  if (leadAgent && !TEAM_IDS.includes(leadAgent)) return { ok: false, error: `leadAgent must be a real team id: ${TEAM_IDS.join(', ')}` };
  const status = PROJECT_STATUSES.includes(str(args.status).toUpperCase()) ? str(args.status).toUpperCase() : 'PLANNING';
  const priority = SOP_PRIORITIES.includes(str(args.priority).toUpperCase()) ? str(args.priority).toUpperCase() : 'MEDIUM';
  try {
    const proj = await prisma.aiProject.create({
      data: {
        name: name.slice(0, 200),
        description: str(args.description).slice(0, 3000),
        parentId, status, priority,
        leadAgent,
        dueDate: str(args.dueDate).slice(0, 40) || null,
        createdBy,
      },
    });
    return { ok: true, created: { id: proj.id, name: proj.name, status: proj.status, parentId: proj.parentId } };
  } catch (e) {
    return { ok: false, error: `project create failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolProjectUpdate(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = str(args.id).trim();
  if (!id) return { ok: false, error: 'id is required (call projects_read first)' };
  const data: Record<string, string | number | null> = {};
  if (str(args.status)) {
    const st = str(args.status).toUpperCase();
    if (!PROJECT_STATUSES.includes(st)) return { ok: false, error: `status must be one of ${PROJECT_STATUSES.join(', ')}` };
    data.status = st;
  }
  if (str(args.priority)) {
    const pr = str(args.priority).toUpperCase();
    if (!SOP_PRIORITIES.includes(pr)) return { ok: false, error: `priority must be one of ${SOP_PRIORITIES.join(', ')}` };
    data.priority = pr;
  }
  if (args.progress !== undefined && args.progress !== '') {
    const prog = Math.max(0, Math.min(100, Math.round(num(args.progress))));
    data.progress = prog;
  }
  if (str(args.leadAgent)) {
    const la = str(args.leadAgent).toLowerCase();
    if (!TEAM_IDS.includes(la)) return { ok: false, error: `leadAgent must be a real team id: ${TEAM_IDS.join(', ')}` };
    data.leadAgent = la;
  }
  if (args.dueDate !== undefined) data.dueDate = str(args.dueDate).slice(0, 40) || null;
  if (Object.keys(data).length === 0) return { ok: false, error: 'nothing to update (pass status, priority, progress, leadAgent or dueDate)' };
  try {
    const updated = await prisma.aiProject.update({ where: { id }, data });
    return { ok: true, updated: { id: updated.id, name: updated.name, status: updated.status, progress: updated.progress } };
  } catch {
    return { ok: false, error: 'project not found — call projects_read first for real ids' };
  }
}

async function toolProjectTaskCreate(args: Record<string, unknown>, createdBy: string): Promise<Record<string, unknown>> {
  const title = str(args.title).trim();
  if (!title) return { ok: false, error: 'title is required' };
  // Accept a real project id OR the project name — models keep sending the
  // name, and a hard failure made them narrate success instead of retrying.
  let projectId = str(args.projectId).trim() || null;
  if (projectId) {
    let proj = await prisma.aiProject.findUnique({ where: { id: projectId } }).catch(() => null);
    if (!proj) {
      proj = await prisma.aiProject.findFirst({
        where: { OR: [{ name: projectId }, { name: { startsWith: projectId } }] },
      }).catch(() => null);
    }
    if (!proj) return { ok: false, error: 'project not found — call projects_read first and use a real project id or exact name' };
    projectId = proj.id;
  }
  const rawAssignee = str(args.assignee).trim();
  const assignee = rawAssignee ? resolveAssignee(rawAssignee) : null;
  if (rawAssignee && !assignee) {
    return { ok: false, error: `assignee "${rawAssignee}" is unknown. Use a team id (nitya, captain, qa, cto, backend, support...) or an agent name like "Arjun Patel".` };
  }
  const priority = SOP_PRIORITIES.includes(str(args.priority).toUpperCase()) ? str(args.priority).toUpperCase() : 'MEDIUM';
  try {
    const task = await prisma.aiProjectTask.create({
      data: {
        title: title.slice(0, 300),
        details: str(args.details).slice(0, 4000),
        projectId, assignee, priority,
        dueDate: str(args.dueDate).slice(0, 40) || null,
        createdBy,
      },
    });
    return { ok: true, created: { id: task.id, title: task.title, assignee: task.assignee, projectId: task.projectId } };
  } catch (e) {
    return { ok: false, error: `task create failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function toolProjectTaskUpdate(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = str(args.id).trim();
  if (!id) return { ok: false, error: 'id is required (call projects_read first)' };
  const data: Record<string, string | null> = {};
  if (str(args.status)) {
    const st = str(args.status).toUpperCase();
    if (!TASK_STATUSES.includes(st)) return { ok: false, error: `status must be one of ${TASK_STATUSES.join(', ')}` };
    data.status = st;
  }
  if (str(args.workLog)) data.workLog = str(args.workLog).slice(0, 2000);
  if (str(args.assignee)) {
    const a = str(args.assignee).toLowerCase();
    if (!TEAM_IDS.includes(a)) return { ok: false, error: `assignee must be a real team id: ${TEAM_IDS.join(', ')}` };
    data.assignee = a;
  }
  if (str(args.priority)) {
    const pr = str(args.priority).toUpperCase();
    if (!SOP_PRIORITIES.includes(pr)) return { ok: false, error: `priority must be one of ${SOP_PRIORITIES.join(', ')}` };
    data.priority = pr;
  }
  if (Object.keys(data).length === 0) return { ok: false, error: 'nothing to update (pass status, workLog, assignee or priority)' };
  try {
    const updated = await prisma.aiProjectTask.update({ where: { id }, data });
    return { ok: true, updated: { id: updated.id, title: updated.title, status: updated.status, assignee: updated.assignee } };
  } catch {
    return { ok: false, error: 'task not found — call projects_read first for real ids' };
  }
}

async function toolGithubOverview(): Promise<Record<string, unknown>> {
  const token = process.env.GITHUB_TOKEN || '';
  const repo = (process.env.GITHUB_REPO || 'durgacap/stayeg').trim();
  if (!token) return { ok: false, error: 'GITHUB_TOKEN not configured' };
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'stayeg-os' };
  try {
    const [repoRes, commitsRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}`, { headers, cache: 'no-store' }),
      fetch(`https://api.github.com/repos/${repo}/commits?per_page=10`, { headers, cache: 'no-store' }),
    ]);
    if (!repoRes.ok) return { ok: false, error: `github api ${repoRes.status}` };
    const repoJson = asRecord(await repoRes.json());
    const commits = commitsRes.ok
      ? asArray(await commitsRes.json()).map((c) => {
          const cm = asRecord(c.commit);
          const author = asRecord(cm.author);
          return {
            sha: str(c.sha).slice(0, 7),
            message: str(cm.message).split('\n')[0].slice(0, 120),
            author: str(author.name),
            date: str(author.date),
          };
        })
      : [];
    return {
      ok: true,
      repo: { name: str(repoJson.full_name), branch: str(repoJson.default_branch), visibility: str(repoJson.private) === 'true' ? 'private' : 'public' },
      recentCommits: commits,
      note: 'Read-only view. Code changes are proposed by the CTO and applied through the founder\'s approved workflow.',
    };
  } catch (e) {
    return { ok: false, error: `github check failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

const SOCIAL_PLATFORM_HINTS: Record<string, string> = {
  youtube: 'site:youtube.com',
  instagram: 'site:instagram.com',
  facebook: 'site:facebook.com',
  linkedin: 'site:linkedin.com',
  reddit: '(site:reddit.com OR site:quora.com)',
  x: '(site:x.com OR site:twitter.com)',
  any: '',
};

/**
 * social_research — free public research across YouTube / Instagram / Facebook /
 * LinkedIn / Reddit / X for marketing agents. No API keys needed: powered by the
 * shared search fallback chain (workspace search or DuckDuckGo on Vercel).
 */
async function toolSocialResearch(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const topic = str(args.topic).trim();
  if (!topic) return { ok: false, error: 'topic is required' };
  const platform = str(args.platform).trim().toLowerCase() || 'youtube';
  const hint = SOCIAL_PLATFORM_HINTS[platform];
  if (hint === undefined) {
    return { ok: false, error: `platform must be one of: ${Object.keys(SOCIAL_PLATFORM_HINTS).join(', ')}` };
  }
  const query = `${topic} ${hint}`.trim();
  const recency = num(args.recency_days) > 0 ? num(args.recency_days) : 90;
  try {
    const results = await llmWebSearch(query.slice(0, 300), recency);
    return {
      ok: true,
      platform,
      query,
      count: results.length,
      results: results.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet, source: r.source })),
      note: results.length === 0 ? 'No results found — propose the plan from your own marketing expertise instead.' : undefined,
    };
  } catch (e) {
    return { ok: false, error: `social_research failed: ${e instanceof Error ? e.message : 'unknown'}` };
  }
}

async function executeTool(tool: AgentToolName, args: Record<string, unknown>, ctx: ToolCtx, createdBy: string): Promise<Record<string, unknown>> {
  switch (tool) {
    case 'platform_stats': return toolPlatformStats();
    case 'system_health': return toolSystemHealth();
    case 'web_search': return toolWebSearch(args);
    case 'social_research': return toolSocialResearch(args);
    case 'tasks_read': return toolTasksRead();
    case 'tasks_create': return toolTasksCreate(args, createdBy);
    case 'tasks_update': return toolTasksUpdate(args);
    case 'free_tools_catalog': return { ok: true, catalog: freeToolsCatalogText() };
    case 'sops_read': return toolSopsRead(ctx.agentId, ctx.agentDept);
    case 'projects_read': return toolProjectsRead();
    case 'project_create': return toolProjectCreate(args, createdBy);
    case 'project_update': return toolProjectUpdate(args);
    case 'project_task_create': return toolProjectTaskCreate(args, createdBy);
    case 'project_task_update': return toolProjectTaskUpdate(args);
    case 'github_overview': return toolGithubOverview();
    default: return { ok: false, error: `unknown tool ${tool}` };
  }
}

// ────────────────────────────────────────────────────────────
// Model JSON protocol parsing (same proven approach as /api/ai-chat)
// ────────────────────────────────────────────────────────────

interface ModelTurn { tool?: string; args?: Record<string, unknown>; answer?: string }

/**
 * Extract every top-level JSON object from a model reply. Models often batch
 * several tool calls in one turn ({"tool":...}\n{"tool":...}) or wrap them in
 * an array — a naive first-{...last-} slice chokes on that, which used to make
 * the agent look "blocked". A brace-matching scanner reads each object safely.
 */
function extractJsonObjects(raw: string): ModelTurn[] {
  if (!raw) return [];
  const s = raw.trim().replace(/```[a-zA-Z]*\n?/g, '').trim();
  const out: ModelTurn[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && start >= 0) {
          try { out.push(JSON.parse(s.slice(start, i + 1)) as ModelTurn); } catch { /* skip malformed object */ }
          start = -1;
        }
      }
    }
  }
  return out;
}

// ────────────────────────────────────────────────────────────
// Live data snapshots — injected into the system prompt so agents NEVER
// hallucinate numbers. Cached briefly to keep latency low.
// ────────────────────────────────────────────────────────────

let statsCache: { at: number; data: Record<string, unknown> } | null = null;
async function statsSnapshot(): Promise<Record<string, unknown>> {
  if (statsCache && Date.now() - statsCache.at < 60000) return statsCache.data;
  const data = await toolPlatformStats();
  statsCache = { at: Date.now(), data };
  return data;
}

let tasksCache: { at: number; data: string } | null = null;
async function tasksSnapshotText(): Promise<string> {
  if (tasksCache && Date.now() - tasksCache.at < 15000) return tasksCache.data;
  try {
    const tasks = await prisma.aiTeamTask.findMany({ orderBy: [{ createdAt: 'desc' }], take: 30 });
    if (tasks.length === 0) {
      tasksCache = { at: Date.now(), data: 'TASK BOARD IS EMPTY (0 tasks).' };
      return tasksCache.data;
    }
    tasksCache = {
      at: Date.now(),
      data: 'CURRENT TASK BOARD (real data):\n' + tasks.map((t) => `- [${t.status}][${t.priority}] ${t.title} (assigned: ${t.assignee}${t.dueDate ? `, due: ${t.dueDate}` : ''})`).join('\n'),
    };
    return tasksCache.data;
  } catch {
    return 'TASK BOARD: temporarily unreadable.';
  }
}

// ────────────────────────────────────────────────────────────
// Handlers
// ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const agentId = String(body?.agentId || '');
  const agent = getAgent(agentId);
  if (!agent) {
    return NextResponse.json({ error: `unknown agentId. Valid: ${TEAM_IDS.join(', ')}` }, { status: 400 });
  }
  const langRaw = String(body?.language || 'auto');
  const lang = ['en', 'hi', 'te', 'kn'].includes(langRaw) ? langRaw : 'auto';
  const channel: ToolCtx['channel'] = body?.channel === 'telegram' ? 'telegram' : 'web';
  // Voice-call mode (Talking Mode): the reply is SPOKEN aloud, so it must be
  // short and human — the founder said the old voice sounded robotic and
  // over-expressive. One rule fixes it: talk like a person on a call.
  const voiceMode = body?.mode === 'voice';

  // ── Main-admin access control: the founder can switch the AI Team off ──
  const gate = await agentModuleGate(channel === 'telegram' ? 'telegram' : 'ai_team');
  if (gate) {
    return NextResponse.json({ success: false, reply: gate, fallback: true, gated: true }, { status: 403 });
  }

  // ── Auth: founder console (JWT session, ADMIN only) OR internal bridge ──
  let createdBy = 'founder';
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) {
    createdBy = 'telegram';
  } else {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    if (auth.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden: the AI Team console is restricted to the admin' }, { status: 403 });
    }
    createdBy = auth.user.name || auth.user.email || 'founder';
  }

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const history: ChatMessage[] = rawMessages
    .filter((m: unknown) => m && typeof m === 'object' && typeof (m as Record<string, unknown>).content === 'string')
    .map((m: Record<string, unknown>) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content).slice(0, 4000),
    }))
    .slice(-HISTORY_CAP);
  if (history.length === 0) {
    return NextResponse.json({ error: 'messages must contain at least one user message' }, { status: 400 });
  }

  const channelRule = channel === 'telegram'
    ? 'You are replying inside Telegram: keep the final answer under 300 words, plain text only (no markdown tables), short lines.'
    : 'You are replying inside the StayEg AI Team console: concise, structured, plain text with simple dashes for lists.';
  const voiceRule = voiceMode
    ? 'VOICE CALL RULE — everything you write is spoken aloud in a live voice call: (1) Keep it SHORT: 1-3 short sentences unless the human explicitly asks for details. (2) Talk like a real person on a phone call — natural, calm, warm; small pauses via commas and periods. (3) NEVER use markdown, bullets, asterisks, numbered lists, emojis or symbols like "->". (4) One idea per message; if there is more, offer "want me to continue?". (5) Numbers and names are fine — read them out simply. (6) No stage directions, no acting notes, just natural speech. (7) SOUND HUMAN, NOT LIKE A BOT: never say "I would be happy to", "Certainly", "Of course!", "Great question", "How can I assist", "Is there anything else", "I am here to help", or "As an AI". Use contractions (I will -> I\'ll, it is -> it\'s). (8) CALM, NOT A CARTOON: interjections like "Ayyo!", "Cheppu", "Super!" at most ONCE in several messages — never open two replies the same way, never start with an exclamation every time. Quiet confidence sounds more real than excitement.'
    : '';

  // Live snapshots — deterministic grounding so agents report real numbers.
  const snapshotParts: string[] = [];
  if (agent.tools.includes('platform_stats')) {
    const s = await statsSnapshot();
    snapshotParts.push('LIVE PLATFORM STATS (real, use these exact numbers, never invent others):\n' + JSON.stringify(s));
  }
  if (agent.tools.includes('tasks_read')) {
    snapshotParts.push(await tasksSnapshotText() + '\nIf the human asks about tasks, progress, status or the board, base your answer ONLY on the board above (or call tasks_read for a fresh read).');
  }
  if (agent.tools.includes('free_tools_catalog')) {
    snapshotParts.push('FREE TOOLS CATALOG (real, your curated list):\n' + freeToolsCatalogText());
  }

  // Founder's standing orders — EVERY agent obeys the SOPs addressed to them.
  try {
    const sops = await prisma.agentSop.findMany({
      where: { status: 'ACTIVE', OR: [{ agentId: agent.id }, { dept: agent.dept }, { dept: 'ALL' }] },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      take: 10,
    });
    if (sops.length > 0) {
      snapshotParts.push(
        "FOUNDER'S STANDING ORDERS (SOPs) — these are real instructions from the founder. Follow them in every answer; they override your defaults:\n" +
        sops
          .map((x, i) => `${i + 1}. [${x.priority}] ${x.title}: ${x.content.slice(0, 400)}`)
          .join('\n')
      );
    }
  } catch {
    // SOP read failure must never break the chat.
  }

  // Project board snapshot for coordination agents.
  if (agent.tools.includes('projects_read')) {
    try {
      const projects = await prisma.aiProject.findMany({ orderBy: [{ createdAt: 'desc' }], take: 15 });
      if (projects.length > 0) {
        const counts = await prisma.aiProjectTask.groupBy({ by: ['projectId', 'status'], _count: { _all: true } });
        const line = (p: { id: string; name: string; status: string; progress: number; parentId: string | null; leadAgent: string | null }) => {
          const open = counts.filter((c) => c.projectId === p.id && ['TODO', 'IN_PROGRESS', 'BLOCKED'].includes(c.status)).reduce((a, c) => a + c._count._all, 0);
          return `- id: ${p.id} — ${p.name}${p.parentId ? ' (sub-project)' : ''}: ${p.status}, ${p.progress}% done, lead: ${p.leadAgent || 'none'}, open tasks: ${open}`;
        };
        snapshotParts.push('LIVE PROJECT BOARD (real data, use these exact statuses). To add a task to one of these projects you MUST pass its id as projectId in project_task_create:\n' + projects.map(line).join('\n'));
      }
    } catch {
      // ignore
    }
  }

  const system: ChatMessage = {
    role: 'assistant',
    content: [
      agent.systemPrompt,
      `Your current duty: ${agent.role} — responsibilities: ${agent.responsibilities.join('; ')}.${agent.experience ? ` ${agent.experience}` : ''}${agent.parent ? ` You report to ${getAgent(agent.parent)?.name || agent.parent} and coordinate with them daily.` : ''}`,
      `Available tools: ${agent.tools.length > 0 ? agent.tools.join(', ') : 'NONE (answer directly from your own expertise)'}.`,
      `TEAMMATES: ${AGENTS.map((a) => `${a.name} (${a.role})`).join('; ')}. You are a real team — when a question belongs to another teammate's specialty, say so and what you would hand to them.`,
      `LANGUAGE: ${languageInstruction(lang)}`,
      channelRule,
      ...(voiceRule ? [voiceRule] : []),
      `Today is ${new Date().toISOString().slice(0, 10)} (IST). The human you are talking to is the founder (or a team member they authorised) — address them naturally, never call them by your own name.`,
      ...(snapshotParts.length > 0 ? ['REAL-TIME DATA (authoritative):\n' + snapshotParts.join('\n\n')] : []),
    ].join('\n\n'),
  };

  // Tool-less agents: single direct call, no JSON protocol.
  if (agent.tools.length === 0) {
    try {
      const reply = await llmChatComplete([system, ...history]);
      if (!reply) return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
      return NextResponse.json({ success: true, reply, agent: { id: agent.id, name: agent.name, role: agent.role } });
    } catch (e) {
      console.error('ai-team chat (direct) error:', e);
      return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
    }
  }

  // Tool loop.
  const messages: ChatMessage[] = [system, ...history];
  const toolCalls: string[] = [];

  const stripFences = (raw: string): string => raw.trim().replace(/```[a-zA-Z]*\n?/g, '').trim();

  // Does the founder's latest real message look like WORK (needs tools) rather
  // than small talk? Used to decide whether a natural-language model turn may
  // pass through directly or must first be nudged onto the tool protocol —
  // otherwise the model "claims" it created projects without calling tools.
  const ACTION_WORDS = /\b(create|created|creates|add|added|assign|assigned|update|updated|delete|remove|make|made|build|plan|schedule|run|track|report|stats|statistics|status|health|github|commit|search|research|find|list|show|read|post|campaign|ticket|sop|sops|project|projects|task|tasks|board|onboard|draft|write|prepare|summar|analy)/i;
  // Claims of COMPLETED work — used only to catch "I created it" lies, never
  // to block normal conversation (the old JSON straitjacket is gone).
  // NOTE: no single leading \b — a \b before the group would kill the
  // "**Project**" alternative (no word boundary before a '*'). Boundaries are
  // placed per-alternative instead.
  const CLAIM_WORDS = /(i('ve| have| had)? ?(already )?(created|added|assigned|updated|deleted|removed|completed|finished|scheduled|fixed|deployed|posted|prepared|made|built|set up)\b|(added|created|assigned|scheduled|completed)\s+(a|an|the|another|one)?\s*(task|project|sub-?project|sop|ticket|campaign)\b|done[!.,]|done done|done and dusted|task is done|project is live|(task|project)\*? ?(is|has been) ?(created|added|assigned|done|complete[ds]?)|here('s| is) (the|a) (task|project|plan|breakdown)|\*\*(task|project|assignee|status)\*\*|✅)/i;
  // Promises of FUTURE work in the reply itself ("now I'll create the task") —
  // the model narrating what it is ABOUT to do instead of actually doing it.
  const ACTION_PROMISE = /\b(now i'?ll|i will|i'?ll|let me|going to|shall i)\s+(now\s+)?(create|add|assign|update|delete|remove|make|build|set up|schedule|post|fix|write|prepare|break(ing)? (it )?down|split)/i;
  // Performative narration: the reply OPENS by announcing the action it claims
  // to be doing ("Adding \"X\" to the project right away", "Creating a task…").
  // Observed verbatim from a real turn where the model created NOTHING — the
  // first-person-future patterns above missed this participle style.
  const ACTION_NARRATION = /(^|[.!?]\s+["']?)(adding|creating|assigning|updating|deleting|removing|scheduling|setting up|building|making|writing|preparing|drafting|posting)\s+(a|an|the|one|another|\d|["'])/i;
  const lastFounderMessage = (() => {
    for (let idx = messages.length - 1; idx >= 0; idx--) {
      const c = messages[idx].content;
      if (messages[idx].role === 'user' && !c.startsWith('TOOL_RESULT') && !c.startsWith('SYSTEM_NOTE')) return c;
    }
    return '';
  })();
  const workIntent = ACTION_WORDS.test(lastFounderMessage);
  let nudges = 0;
  const MAX_NUDGES = 2;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let content = '';
    try {
      content = await llmChatComplete(messages);
    } catch (e) {
      console.error('ai-team chat (loop) LLM error:', e);
      return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
    }

    const cleaned = stripFences(content);
    const turns = extractJsonObjects(cleaned);
    if (turns.length === 0) {
      // Natural human reply — ALWAYS delivered instantly. The founder NEVER
      // sees protocol machinery or "JSON blocking". The only exception:
      // (a) the reply CLAIMS finished work while no tool was ever called, or
      // (b) the reply PROMISES more work ("now I'll create the task") — the
      //     model narrating instead of executing. One gentle internal nudge
      //     forces the real tool call; conversation itself is never blocked.
      if (cleaned.length > 0 && !cleaned.startsWith('{')) {
        // Explicit future promises always nudge (the model may owe MORE steps
        // after one tool). Participle narration only nudges when NOTHING ran
        // yet — after real tools it is just a summary, and nudging could cause
        // duplicate actions.
        const promisesMore = ACTION_PROMISE.test(cleaned) || (toolCalls.length === 0 && ACTION_NARRATION.test(cleaned));
        const claimsWork = workIntent && toolCalls.length === 0 && CLAIM_WORDS.test(cleaned);
        if ((!claimsWork && !promisesMore) || nudges >= MAX_NUDGES) {
          return NextResponse.json({
            success: true,
            reply: cleaned.slice(0, 6000),
            agent: { id: agent.id, name: agent.name, role: agent.role },
            toolCalls,
          });
        }
        nudges += 1;
        console.error(`ai-team chat: NUDGE #${nudges} fired for ${agent.id} (claim=${claimsWork}, promise=${promisesMore}, toolsSoFar=${toolCalls.length})`);
        messages.push({
          role: 'user',
          content: promisesMore
            ? 'SYSTEM_NOTE (internal machinery — the founder never sees this message): your reply promises work you have not actually done yet (e.g. "now I will create the task"). Do it RIGHT NOW: output ONE tool call — {"tool":"<name>","args":{...}} — then continue until the work is really done, and only then answer the human in plain text. A promise is not an action. Never mention this note, never mention JSON.'
            : 'SYSTEM_NOTE (internal machinery — the founder never sees this message): your reply sounds like you already finished an action, but no tool was called, so that claim would be false. If an action is still needed, output ONE tool call now: {"tool":"<name>","args":{...}} (JSON is ONLY for tool calls). If no action is needed, keep your reply exactly as it was — plain, natural human text. Never mention this note, never mention JSON.',
        });
        continue;
      }
      // The model attempted a protocol object but it was malformed. Nudge ONCE;
      // after that, deliver the most readable text we have instead of looping —
      // a stuck agent is worse than an imperfect reply.
      console.error('ai-team chat: malformed protocol output (iteration', i, '):', cleaned.slice(0, 200));
      if (nudges >= MAX_NUDGES) {
        const readable = cleaned.replace(/\{[^\n]*\}/g, ' ').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim();
        const rescue = readable.length >= 20 ? readable.slice(0, 3000) : FALLBACK_TEXT.en;
        return NextResponse.json({ success: true, reply: rescue, agent: { id: agent.id, name: agent.name, role: agent.role }, toolCalls });
      }
      nudges += 1;
      messages.push({
        role: 'user',
        content: 'SYSTEM_NOTE (internal machinery — the founder never sees this message): your last output was not valid. Remember: to use a tool output ONLY {"tool":"<name>","args":{...}} on its own line; to answer the human, write PLAIN TEXT with no JSON and no code fences. Never mention this note.',
      });
      continue;
    }

    // Protocol turn(s) — process every tool call in order; the first "answer"
    // wins. Several tools may arrive batched in one reply.
    let executed = false;
    for (const turn of turns) {
      if (turn.answer !== undefined) {
        return NextResponse.json({
          success: true,
          reply: String(turn.answer).slice(0, 6000),
          agent: { id: agent.id, name: agent.name, role: agent.role },
          toolCalls,
        });
      }
      const toolName = String(turn.tool || '') as AgentToolName;
      if (!agent.tools.includes(toolName)) {
        messages.push({ role: 'user', content: `TOOL_RESULT: {"ok":false,"error":"Tool '${toolName}' is not available to you. Your tools: ${agent.tools.join(', ')}."} — Now reply to the human in plain text, no JSON.` });
        executed = true;
        continue;
      }
      toolCalls.push(toolName);
      const result = await executeTool(toolName, asRecord(turn.args), { channel, agentId: agent.id, agentDept: agent.dept }, createdBy);
      // Transparent machinery: every real tool result lands in dev.log so the
      // founder can audit that agents DO the work they claim.
      console.error('ai-team chat: tool', toolName, '→', JSON.stringify(result).slice(0, 240));
      const payload = ('TOOL_RESULT: ' + JSON.stringify(result)).slice(0, MAX_TOOL_CHARS);
      messages.push({ role: 'user', content: payload });
      executed = true;
    }
    if (!executed) {
      // Objects existed but none were usable — treat as malformed this round.
      nudges += 1;
      if (nudges > MAX_NUDGES) {
        return NextResponse.json({ success: true, reply: FALLBACK_TEXT.en, fallback: true, agent: { id: agent.id, name: agent.name, role: agent.role }, toolCalls });
      }
      messages.push({
        role: 'user',
        content: 'SYSTEM_NOTE (internal machinery — the founder never sees this message): your output contained objects but none were valid tool calls. To use a tool output ONLY {"tool":"<name>","args":{...}}; to answer the human, write PLAIN TEXT with no JSON.',
      });
    }
  }

  return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
}
