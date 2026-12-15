/**
 * POST /api/ai-team/meeting — team meeting room: several agents discuss an
 * agenda in front of the founder, then Captain Aarya (PM) synthesizes a
 * coordination summary with decisions, action items and owners.
 *
 * Zero cost: every participant is the built-in AI SDK with a role prompt.
 * Flow (sequential, keeps agents aware of what teammates just said):
 *   1. Live grounding: platform stats + task board snapshot (real numbers)
 *   2. Each participant speaks in role, building on previous statements
 *   3. Captain Aarya moderates the synthesis (always, even if not selected)
 *
 * Auth: ADMIN/STAFF JWT session OR x-internal-secret (internal bridge/tests).
 *
 * Request:  { participants: string[] (2-4 agent ids), agenda: string, language?: string }
 * Response: { success, agenda, participants, transcript: [{agentId,name,role,reply}], summary, moderator }
 */

import { NextRequest, NextResponse } from 'next/server';
import type { ChatMessage } from 'z-ai-web-dev-sdk';
import { requireSession } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getAgent, languageInstruction, AGENTS } from '@/lib/ai-team/agents';

const MAX_PARTICIPANTS = 4;
const MAX_STATEMENTS_CHARS = 9000;
const STATEMENT_WORD_CAP = 150;

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

// ── Live grounding (compact local copies so meetings always use real data) ──

async function statsSnapshot(): Promise<Record<string, unknown>> {
  const admin = supabaseAdmin;
  const count = async (table: string, col?: string, val?: string): Promise<number> => {
    try {
      let q = admin.from(table).select('*', { count: 'exact', head: true });
      if (col && val !== undefined) q = q.eq(col, val);
      const { count, error } = await q;
      return error ? -1 : (count ?? 0);
    } catch {
      return -1;
    }
  };
  const [pgsTotal, pgsApproved, usersTotal, tenants, owners, bookingsTotal, complaintsOpen] = await Promise.all([
    count('pgs'), count('pgs', 'status', 'APPROVED'), count('users'),
    count('users', 'role', 'TENANT'), count('users', 'role', 'OWNER'),
    count('bookings'), count('complaints', 'status', 'OPEN'),
  ]);
  if (pgsTotal < 0 && usersTotal < 0) return { ok: false, note: 'Supabase unreachable — do not quote numbers.' };
  return {
    ok: true,
    listings: { total: pgsTotal, approved: pgsApproved },
    users: { total: usersTotal, tenants, owners },
    bookings: { total: bookingsTotal },
    complaintsOpen,
  };
}

async function tasksSnapshotText(): Promise<string> {
  try {
    const tasks = await prisma.aiTeamTask.findMany({ orderBy: [{ createdAt: 'desc' }], take: 20 });
    if (tasks.length === 0) return 'TASK BOARD IS EMPTY.';
    return 'CURRENT TASK BOARD (real):\n' + tasks.map((t) => `- [${t.status}][${t.priority}] ${t.title} (assigned: ${t.assignee})`).join('\n');
  } catch {
    return 'TASK BOARD: temporarily unreadable.';
  }
}

// ── Auth ──

async function authorize(request: NextRequest): Promise<{ ok: boolean; name?: string }> {
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) return { ok: true, name: 'internal' };
  const auth = await requireSession(request);
  if ('error' in auth) return { ok: false };
  if (!['ADMIN', 'STAFF'].includes(auth.user.role)) return { ok: false };
  return { ok: true, name: auth.user.name || auth.user.email || 'founder' };
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Forbidden: the meeting room requires ADMIN or STAFF role' }, { status: 403 });
  }

  const body = asRecord(await request.json().catch(() => null));
  const rawParticipants = Array.isArray(body.participants) ? body.participants : [];
  const ids: string[] = [];
  for (const p of rawParticipants.slice(0, MAX_PARTICIPANTS)) {
    const id = String(p);
    if (getAgent(id) && !ids.includes(id)) ids.push(id);
  }
  const agenda = String(body.agenda || '').trim().slice(0, 2000);
  if (ids.length < 2) {
    return NextResponse.json({ error: `participants must be 2-${MAX_PARTICIPANTS} valid agent ids` }, { status: 400 });
  }
  if (agenda.length < 5) {
    return NextResponse.json({ error: 'agenda is required (at least a few words)' }, { status: 400 });
  }
  const langRaw = String(body.language || 'auto');
  const lang = ['en', 'hi', 'te', 'kn'].includes(langRaw) ? langRaw : 'auto';

  // Ground everyone in the same live facts.
  const [stats, tasks] = await Promise.all([statsSnapshot(), tasksSnapshotText()]);
  const grounding = `MEETING GROUNDING (real data — quote only these numbers, never invent):\nPlatform stats: ${JSON.stringify(stats)}\n${tasks}`;

  // Sequential statements — each agent sees what teammates already said.
  const statements: { agentId: string; name: string; role: string; reply: string }[] = [];
  let transcriptText = '';
  const ZAI = (await import('z-ai-web-dev-sdk')).default;
  const zai = await ZAI.create();

  for (const id of ids) {
    const agent = getAgent(id);
    if (!agent) continue;
    const prior = transcriptText
      ? `WHAT YOUR TEAMMATES ALREADY SAID (do NOT repeat them — build on, agree, or politely disagree):\n${transcriptText}`
      : 'You are the first speaker.';
    const system: ChatMessage = {
      role: 'assistant',
      content: [
        agent.systemPrompt,
        `You are in a LIVE team meeting with the founder. Attendees: ${ids.map((x) => `${getAgent(x)?.name} (${getAgent(x)?.role})`).join(', ')}.`,
        `Your duty: ${agent.role}. ${agent.experience || ''}`,
        grounding,
        `LANGUAGE: ${languageInstruction(lang)}`,
        `MEETING RULES: Speak ONCE, max ${STATEMENT_WORD_CAP} words. Be concrete — numbers, plans, owners, dates. Reference teammates by first name. End with your single most important recommendation. Plain text, no markdown tables.`,
      ].join('\n\n'),
    };
    const user: ChatMessage = {
      role: 'user',
      content: `AGENDA from the founder: ${agenda}\n\n${prior}\n\nGive your statement now.`,
    };
    let reply = '';
    try {
      const completion = await zai.chat.completions.create({
        messages: [system, user],
        thinking: { type: 'disabled' },
      });
      reply = String(completion?.choices?.[0]?.message?.content || '').trim();
    } catch (e) {
      console.error('ai-team meeting (participant) error:', e);
    }
    if (!reply) reply = '(Could not respond just now — connection hiccup.)';
    statements.push({ agentId: agent.id, name: agent.name, role: agent.role, reply: reply.slice(0, 2200) });
    transcriptText = (`${agent.name} (${agent.role}): ${reply}`).slice(-MAX_STATEMENTS_CHARS) + '\n---\n';
  }

  // Captain Aarya always moderates the synthesis — even if not a participant.
  const captain = getAgent('captain');
  const moderator = captain ? { agentId: captain.id, name: captain.name, role: captain.role } : null;
  let summary = '';
  if (captain) {
    const system: ChatMessage = {
      role: 'assistant',
      content: [
        captain.systemPrompt,
        `You are MODERATING a team meeting as Chief of Staff. You have everyone's statements below.`,
        grounding,
        `LANGUAGE: ${languageInstruction(lang)}`,
        `Produce the COORDINATION SUMMARY, max 220 words, exactly these 4 sections with simple dashes:
1) DECISIONS — what the team agrees to do
2) ACTION ITEMS — each with owner agent name and a deadline (use real team names: ${AGENTS.map((a) => a.name).join(', ')})
3) RISKS — top risks or unknowns
4) NEXT CHECKPOINT — when/how the founder should follow up`,
      ].join('\n\n'),
    };
    const user: ChatMessage = {
      role: 'user',
      content: `AGENDA: ${agenda}\n\nMEETING TRANSCRIPT:\n${statements.map((s) => `${s.name} (${s.role}): ${s.reply}`).join('\n\n')}\n\nGive the coordination summary now.`,
    };
    try {
      const completion = await zai.chat.completions.create({
        messages: [system, user],
        thinking: { type: 'disabled' },
      });
      summary = String(completion?.choices?.[0]?.message?.content || '').trim().slice(0, 3000);
    } catch (e) {
      console.error('ai-team meeting (moderator) error:', e);
    }
  }

  return NextResponse.json({
    success: true,
    agenda,
    participants: ids,
    transcript: statements,
    summary,
    moderator,
    heldAt: new Date().toISOString(),
  });
}
