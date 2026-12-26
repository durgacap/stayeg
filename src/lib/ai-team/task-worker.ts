/**
 * StayEg OS — Task Worker (the missing "doer").
 *
 * The founder's order: agents must take up TODO tasks IMMEDIATELY and finish
 * within minutes — like a real team, not a chat that only answers when asked.
 *
 * What was broken (verified by audit + live test):
 *   - Tasks were created by agents during chats, then sat as TODO forever.
 *     NOTHING in the system ever picked them up — agents only act when the
 *     founder manually prompts them.
 *
 * What this worker does (zero-cost, reuses the free LLM chain):
 *   1. CLAIM — atomically flips up to `limit` oldest TODO tasks to
 *      IN_PROGRESS (updateMany on status=TODO, so racing ticks cannot
 *      double-claim the same task). Unassigned tasks default to nitya
 *      (the lead coordinator); stale IN_PROGRESS claims (>30 min, no work
 *      log) are requeued so a crashed worker never dead-ends a task.
 *   2. EXECUTE — one focused LLM pass: the assignee's own system prompt +
 *      the task + a worker protocol demanding real work now, then a final
 *      board update ({"tool":"project_task_update"|"tasks_update", args}).
 *   3. RECORD — applies the board update (status DONE/BLOCKED + workLog),
 *      and when every task of a project is finished the project itself is
 *      marked COMPLETED at 100%.
 *
 * Hooked into /api/ai-team/automations/tick, which the local keep-alive
 * (scripts/env-guard.sh) pings every ~5 minutes and Vercel Cron daily.
 */

import { prisma } from '@/lib/ai-team/store';
import { llmChatComplete } from '@/lib/ai/llm';
import { getAgent } from '@/lib/ai-team/agents';

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED'] as const;
const PRIORITY_RANK: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const STALE_CLAIM_MS = 30 * 60 * 1000; // 30 minutes
const WORKER_TIME_BUDGET_MS = 45_000; // stay inside the 60s tick maxDuration

export interface WorkerTaskResult {
  taskId: string;
  task: string;
  agent: string;
  ok: boolean;
  status?: string;
  workLog?: string;
  error?: string;
}

/* ── Pull the LAST JSON object (the board update) out of a model reply ── */
function extractLastJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const s = raw.replace(/```[a-zA-Z]*\n?/g, '');
  let start = -1;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === '}') {
      // scan backwards for the matching opening brace
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let j = i; j >= 0; j--) {
        const ch = s[j];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === '\\' && s[j - 1] !== '\\') esc = !esc;
          else if (ch === '"' && !esc && s[j - 1] !== '\\') inStr = false;
          else if (ch === '"') inStr = true;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === '}') depth += 1;
        else if (ch === '{') {
          depth -= 1;
          if (depth === 0) {
            start = j;
            break;
          }
        }
      }
      if (start >= 0) {
        try {
          return JSON.parse(s.slice(start, i + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
      return null;
    }
  }
  return start >= 0 ? null : null;
}

const str = (v: unknown) => String(v ?? '').trim();

function workerSystemPrompt(agentName: string, agentRole: string, agentPrompt: string): string {
  return `${agentPrompt}

TASK WORKER PROTOCOL (autonomous execution):
You have been assigned ONE task from the StayEg board and you must EXECUTE it now, on your own, without asking anyone.
1. Do the real work in this reply: research, analysis, a concrete plan, a draft, a checklist, a bug report, a decision — whatever the task actually needs. Be specific, complete and practical. Use plain text.
2. Then END your reply with EXACTLY ONE board update as JSON (this is mandatory — the board only advances through it):
{"tool":"project_task_update","args":{"id":"<TASK_ID>","status":"DONE","workLog":"<what you actually did — concrete, max 500 chars>"}}
   - Use status "BLOCKED" instead of "DONE" when the task needs something you do not have, and say exactly what is needed in workLog. Never leave a task unupdated.
3. No role-play chatter about "starting" or "will do" — DO it, then report it.`;
}

function buildWorkerUserTurn(taskId: string, title: string, details: string, projectName: string, agentName: string): string {
  return `TASK_ID: ${taskId}
TASK: ${title}
PROJECT: ${projectName || 'StayEg OS'}
DETAILS:
${(details || '(no extra details)').slice(0, 2000)}

Execute this task now, ${agentName}. Finish your reply with the single mandatory JSON board update using TASK_ID ${taskId}.`;
}

/* ── Apply the model's board update ── */
async function applyBoardUpdate(
  turn: Record<string, unknown>,
  taskId: string,
  isProjectTask: boolean
): Promise<{ ok: boolean; status?: string; workLog?: string; error?: string }> {
  const tool = str(turn.tool).toLowerCase();
  if (tool && tool !== 'project_task_update' && tool !== 'tasks_update') {
    return { ok: false, error: `worker must update the task, got tool ${tool}` };
  }
  const args = (turn.args && typeof turn.args === 'object' ? turn.args : {}) as Record<string, unknown>;

  // Accept the update either via args or (robustness) top-level fields.
  const status = str(args.status || turn.status).toUpperCase();
  const workLog = str(args.workLog || turn.workLog).slice(0, 2000);
  if (status && !TASK_STATUSES.includes(status as (typeof TASK_STATUSES)[number])) {
    return { ok: false, error: `invalid status ${status}` };
  }
  if (!status && !workLog) {
    return { ok: false, error: 'board update carried no status and no workLog' };
  }

  const data: Record<string, string> = {};
  if (status) data.status = status;
  if (workLog) data.workLog = workLog;

  if (isProjectTask) {
    await prisma.aiProjectTask.update({ where: { id: taskId }, data });
    if (status === 'DONE' || status === 'REVIEW' || status === 'BLOCKED') {
      await syncProjectProgress(taskId);
    }
  } else {
    await prisma.aiTeamTask.update({ where: { id: taskId }, data });
  }
  return { ok: true, status: status || undefined, workLog: workLog || undefined };
}

/* ── Keep project progress honest when its tasks advance ── */
async function syncProjectProgress(taskId: string): Promise<void> {
  try {
    const t = await prisma.aiProjectTask.findUnique({ where: { id: taskId }, select: { projectId: true } });
    if (!t?.projectId) return;
    const tasks = await prisma.aiProjectTask.findMany({
      where: { projectId: t.projectId },
      select: { status: true },
    });
    if (tasks.length === 0) return;
    const done = tasks.filter((x) => x.status === 'DONE').length;
    const finished = tasks.filter((x) => ['DONE', 'REVIEW', 'BLOCKED'].includes(x.status)).length;
    const progress = Math.round((done / tasks.length) * 100);
    const allFinished = finished === tasks.length;
    await prisma.aiProject.update({
      where: { id: t.projectId },
      data: {
        progress,
        status: allFinished ? 'COMPLETED' : undefined,
      },
    });
  } catch {
    /* progress sync is best-effort — never fail the worker on it */
  }
}

/* ── Execute ONE claimed task with one focused LLM pass ── */
async function executeClaimedTask(
  taskId: string,
  title: string,
  details: string,
  assignee: string,
  projectName: string,
  isProjectTask: boolean
): Promise<WorkerTaskResult> {
  const agent = getAgent(assignee);
  const name = agent?.name || 'Nitya';
  const role = agent?.role || 'Chief Coordinator';
  const prompt = agent?.systemPrompt || '';

  try {
    const reply = await llmChatComplete([
      { role: 'system', content: workerSystemPrompt(name, role, prompt) },
      {
        role: 'user',
        content: buildWorkerUserTurn(taskId, title, details, projectName, name),
      },
    ]);

    const turn = extractLastJsonObject(reply);
    if (!turn) {
      // Model did real work but forgot the board update — record it ourselves.
      const fallbackLog = `Worker auto-log: ${reply.replace(/\s+/g, ' ').slice(0, 450)}`;
      await applyBoardUpdate(
        { tool: isProjectTask ? 'project_task_update' : 'tasks_update', args: { id: taskId, status: 'REVIEW', workLog: fallbackLog } },
        taskId,
        isProjectTask
      );
      return { taskId, task: title, agent: name, ok: true, status: 'REVIEW', workLog: fallbackLog };
    }

    const applied = await applyBoardUpdate(turn, taskId, isProjectTask);
    if (!applied.ok) {
      const log = `Worker: model reply could not be applied (${applied.error}). Raw tail: ${reply.replace(/\s+/g, ' ').slice(-400)}`;
      await applyBoardUpdate(
        { tool: isProjectTask ? 'project_task_update' : 'tasks_update', args: { id: taskId, status: 'REVIEW', workLog: log } },
        taskId,
        isProjectTask
      );
      return { taskId, task: title, agent: name, ok: false, status: 'REVIEW', workLog: log, error: applied.error };
    }
    return { taskId, task: title, agent: name, ok: true, status: applied.status, workLog: applied.workLog };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unknown error';
    // Release the claim so the next tick can retry — never dead-end in IN_PROGRESS.
    try {
      await (isProjectTask
        ? prisma.aiProjectTask.update({ where: { id: taskId }, data: { status: 'TODO', workLog: `worker error: ${msg}` } })
        : prisma.aiTeamTask.update({ where: { id: taskId }, data: { status: 'TODO' } }));
    } catch {
      /* ignore */
    }
    return { taskId, task: title, agent: name, ok: false, error: msg };
  }
}

function byPriorityThenAge(a: { priority: string }, b: { priority: string }): number {
  const diff = (PRIORITY_RANK[b.priority] || 2) - (PRIORITY_RANK[a.priority] || 2);
  return diff;
}

/**
 * Claim and run due tasks. Called from the automations tick heartbeat.
 * Budget: at most `limit` tasks and WORKER_TIME_BUDGET_MS per invocation.
 */
export async function claimAndRunDueTasks(limit = 2): Promise<{
  claimed: number;
  results: WorkerTaskResult[];
  skippedStale: number;
}> {
  const startedAt = Date.now();
  const results: WorkerTaskResult[] = [];
  let claimed = 0;
  let skippedStale = 0;

  // 0) Requeue stale claims (worker crashed / tick killed mid-run).
  const staleCutoff = new Date(Date.now() - STALE_CLAIM_MS);
  try {
    const staleProject = await prisma.aiProjectTask.updateMany({
      where: { status: 'IN_PROGRESS', updatedAt: { lt: staleCutoff }, workLog: '' },
      data: { status: 'TODO' },
    });
    const staleTeam = await prisma.aiTeamTask.updateMany({
      where: { status: 'IN_PROGRESS', updatedAt: { lt: staleCutoff } },
      data: { status: 'TODO' },
    });
    skippedStale = staleProject.count + staleTeam.count;
  } catch {
    /* non-fatal */
  }

  // 1) Project tasks first (they belong to the founder's projects).
  const projectCandidates = (await prisma.aiProjectTask.findMany({
    where: { status: 'TODO' },
    orderBy: { createdAt: 'asc' },
    take: limit + 4,
    select: { id: true, title: true, details: true, assignee: true, priority: true, project: { select: { name: true } } },
  })).sort(byPriorityThenAge);

  for (const c of projectCandidates) {
    if (claimed >= limit || Date.now() - startedAt > WORKER_TIME_BUDGET_MS) break;
    const assignee = c.assignee || 'nitya';
    // Atomic claim: only one racing tick can flip TODO -> IN_PROGRESS.
    const claim = await prisma.aiProjectTask.updateMany({
      where: { id: c.id, status: 'TODO' },
      data: { status: 'IN_PROGRESS', assignee },
    });
    if (claim.count !== 1) continue;
    claimed += 1;
    results.push(
      await executeClaimedTask(c.id, c.title, c.details, assignee, c.project?.name || '', true)
    );
  }

  // 2) Standalone team tasks next.
  if (claimed < limit && Date.now() - startedAt <= WORKER_TIME_BUDGET_MS) {
    const teamCandidates = (await prisma.aiTeamTask.findMany({
      where: { status: 'TODO' },
      orderBy: { createdAt: 'asc' },
      take: limit - claimed + 4,
      select: { id: true, title: true, details: true, assignee: true, priority: true },
    })).sort(byPriorityThenAge);
    for (const c of teamCandidates) {
      if (claimed >= limit || Date.now() - startedAt > WORKER_TIME_BUDGET_MS) break;
      const assignee = c.assignee || 'captain';
      const claim = await prisma.aiTeamTask.updateMany({
        where: { id: c.id, status: 'TODO' },
        data: { status: 'IN_PROGRESS' },
      });
      if (claim.count !== 1) continue;
      claimed += 1;
      results.push(await executeClaimedTask(c.id, c.title, c.details, assignee, '', false));
    }
  }

  return { claimed, results, skippedStale };
}
