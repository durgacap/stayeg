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
 *
 * Auth: ADMIN/STAFF JWT session, OR `x-internal-secret: ADMIN_SECRET`
 * header (used by the Telegram bridge mini-service on this machine only).
 *
 * Request:  { agentId, messages: [{role:'user'|'assistant',content}], language?: 'en'|'hi'|'te'|'kn'|'auto', channel?: 'web'|'telegram' }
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
    const ZAI = (await import('z-ai-web-dev-sdk')).default;
    const zai = await ZAI.create();
    const recency = num(args.recency_days) > 0 ? num(args.recency_days) : undefined;
    const results = await zai.functions.invoke('web_search', { query: query.slice(0, 300), num: 6, recency_days: recency });
    const items = asArray(results).slice(0, 6).map((r) => ({
      title: str(r.name), url: str(r.url), snippet: str(r.snippet).slice(0, 220), date: str(r.date), source: str(r.host_name),
    }));
    return { ok: true, query, results: items };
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

async function toolTasksCreate(args: Record<string, unknown>, createdBy: string): Promise<Record<string, unknown>> {
  const title = str(args.title).trim();
  if (!title) return { ok: false, error: 'title is required' };
  let assignee = str(args.assignee).trim().toLowerCase() || 'captain';
  if (!TEAM_IDS.includes(assignee)) assignee = 'captain';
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
    return { ok: true, created: { id: task.id, title: task.title, assignee: task.assignee, priority: task.priority, dueDate: task.dueDate || 'none' } };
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

async function executeTool(tool: AgentToolName, args: Record<string, unknown>, ctx: ToolCtx, createdBy: string): Promise<Record<string, unknown>> {
  switch (tool) {
    case 'platform_stats': return toolPlatformStats();
    case 'system_health': return toolSystemHealth();
    case 'web_search': return toolWebSearch(args);
    case 'tasks_read': return toolTasksRead();
    case 'tasks_create': return toolTasksCreate(args, createdBy);
    case 'tasks_update': return toolTasksUpdate(args);
    case 'free_tools_catalog': return { ok: true, catalog: freeToolsCatalogText() };
    default: return { ok: false, error: `unknown tool ${tool}` };
  }
}

// ────────────────────────────────────────────────────────────
// Model JSON protocol parsing (same proven approach as /api/ai-chat)
// ────────────────────────────────────────────────────────────

interface ModelTurn { tool?: string; args?: Record<string, unknown>; answer?: string }

function extractJson(raw: string): ModelTurn | null {
  if (!raw) return null;
  let s = raw.trim().replace(/```[a-zA-Z]*\n?/g, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try { return JSON.parse(s.slice(start, end + 1)) as ModelTurn; } catch { return null; }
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

  // ── Auth: founder console (JWT session, ADMIN/STAFF) OR internal bridge ──
  let createdBy = 'founder';
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) {
    createdBy = 'telegram';
  } else {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    if (!['ADMIN', 'STAFF'].includes(auth.user.role)) {
      return NextResponse.json({ error: 'Forbidden: the AI Team console requires ADMIN or STAFF role' }, { status: 403 });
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

  const system: ChatMessage = {
    role: 'assistant',
    content: [
      agent.systemPrompt,
      `Your current duty: ${agent.role} — responsibilities: ${agent.responsibilities.join('; ')}.${agent.experience ? ` ${agent.experience}` : ''}${agent.parent ? ` You report to ${getAgent(agent.parent)?.name || agent.parent} and coordinate with them daily.` : ''}`,
      `Available tools: ${agent.tools.length > 0 ? agent.tools.join(', ') : 'NONE (answer directly from your own expertise)'}.`,
      `TEAMMATES: ${AGENTS.map((a) => `${a.name} (${a.role})`).join('; ')}. You are a real team — when a question belongs to another teammate's specialty, say so and what you would hand to them.`,
      `LANGUAGE: ${languageInstruction(lang)}`,
      channelRule,
      `Today is ${new Date().toISOString().slice(0, 10)} (IST). The human you are talking to is the founder (or a team member they authorised) — address them naturally, never call them by your own name.`,
      ...(snapshotParts.length > 0 ? ['REAL-TIME DATA (authoritative):\n' + snapshotParts.join('\n\n')] : []),
    ].join('\n\n'),
  };

  const ZAI = (await import('z-ai-web-dev-sdk')).default;
  const zai = await ZAI.create();

  // Tool-less agents: single direct call, no JSON protocol.
  if (agent.tools.length === 0) {
    try {
      const completion = await zai.chat.completions.create({
        messages: [system, ...history],
        thinking: { type: 'disabled' },
      });
      const reply = String(completion?.choices?.[0]?.message?.content || '').trim();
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
  let unparseable = 0;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let content = '';
    try {
      const completion = await zai.chat.completions.create({ messages, thinking: { type: 'disabled' } });
      content = String(completion?.choices?.[0]?.message?.content || '');
    } catch (e) {
      console.error('ai-team chat (loop) SDK error:', e);
      return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
    }

    const turn = extractJson(content);
    if (!turn) {
      unparseable += 1;
      console.error('ai-team chat: unparseable output (iteration', i, '):', content.slice(0, 200));
      if (unparseable >= 2) {
        // Last resort: return the raw text if it looks human, else fallback.
        const clean = content.replace(/```[a-zA-Z]*\n?/g, '').trim();
        if (clean.length > 0 && !clean.startsWith('{')) {
          return NextResponse.json({ success: true, reply: clean.slice(0, 3000), agent: { id: agent.id, name: agent.name, role: agent.role }, toolCalls });
        }
        return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
      }
      messages.push({
        role: 'user',
        content: 'SYSTEM_NOTE: Your last reply was not valid JSON. Reply with EXACTLY one JSON object and nothing else: {"tool":"<name>","args":{...}} or {"answer":"<final reply>"}.',
      });
      continue;
    }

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
      messages.push({ role: 'user', content: `TOOL_RESULT: {"ok":false,"error":"Tool '${toolName}' is not available to you. Your tools: ${agent.tools.join(', ')}. Now reply with your final answer JSON."}` });
      continue;
    }
    toolCalls.push(toolName);
    const result = await executeTool(toolName, asRecord(turn.args), { channel }, createdBy);
    const payload = ('TOOL_RESULT: ' + JSON.stringify(result)).slice(0, MAX_TOOL_CHARS);
    messages.push({ role: 'user', content: payload });
  }

  return NextResponse.json({ success: false, reply: FALLBACK_TEXT.en, fallback: true });
}
