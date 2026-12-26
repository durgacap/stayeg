/**
 * StayEg OS — Automation engine (SERVER ONLY)
 * ============================================
 * The founder's n8n-style automation builder, fully in-app and free:
 *   1. The founder describes a job in plain language ("every morning
 *      prepare me a social media post plan and a summary of new PGs").
 *   2. An AI brain turns that prompt into concrete steps + a schedule.
 *   3. The engine runs the steps in order (each step is one AI task,
 *      output of the previous step feeds the next).
 *   4. Every run is tracked (status, output, timing) so the founder
 *      can always see what ran and what it produced.
 *
 * Schedules are simple presets (no cron syntax to learn):
 *   ''             manual only (Run now button)
 *   every_30m      every 30 minutes
 *   every_1h       every hour
 *   every_6h       every 6 hours
 *   daily_9am      every day 09:00 IST
 *   daily_6pm      every day 18:00 IST
 *   weekly_mon_9am every Monday 09:00 IST
 */

import { prisma } from '@/lib/ai-team/store';
import { llmChatComplete } from '@/lib/ai/llm';

export interface AutomationStep {
  title: string;
  instruction: string;
}

export const SCHEDULE_LABELS: Record<string, string> = {
  '': 'Manual (Run now)',
  every_30m: 'Every 30 minutes',
  every_1h: 'Every hour',
  every_6h: 'Every 6 hours',
  daily_9am: 'Daily at 9:00 AM',
  daily_6pm: 'Daily at 6:00 PM',
  weekly_mon_9am: 'Every Monday 9:00 AM',
};

const VALID_SCHEDULES = Object.keys(SCHEDULE_LABELS);
export const MAX_STEPS = 5;

function istParts(d: Date): { h: number; m: number; dow: number } {
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return { h: ist.getUTCHours(), m: ist.getUTCMinutes(), dow: ist.getUTCDay() };
}

/** Compute the next due time (UTC Date) for a schedule preset, from `from`. */
export function computeNextRun(schedule: string, from: Date = new Date()): Date | null {
  if (!schedule || !VALID_SCHEDULES.includes(schedule)) return null;
  const next = new Date(from.getTime());
  const { h } = istParts(from);

  const setIstTime = (base: Date, hour: number, minute = 0, plusDays = 0) => {
    // Current IST date+time shifted to the target wall-clock time.
    const istMidnightUtc = new Date(base.getTime() + 5.5 * 60 * 60 * 1000);
    istMidnightUtc.setUTCHours(hour - 5.5, minute, 0, 0);
    // setUTCHours with fractional hours is unreliable — compute manually.
    const target = new Date(base.getTime() + 5.5 * 60 * 60 * 1000);
    const dayStart = Date.UTC(
      target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate()
    );
    const at = new Date(dayStart + (hour * 60 + minute) * 60 * 1000 - 5.5 * 60 * 60 * 1000);
    if (at.getTime() <= base.getTime()) at.setUTCDate(at.getUTCDate() + 1 + plusDays);
    else if (plusDays > 0) at.setUTCDate(at.getUTCDate() + plusDays);
    return at;
  };

  switch (schedule) {
    case 'every_30m': next.setUTCMinutes(next.getUTCMinutes() + 30, 0, 0); return next;
    case 'every_1h': next.setUTCHours(next.getUTCHours() + 1, 0, 0, 0); return next;
    case 'every_6h':
      next.setUTCHours(Math.ceil((next.getUTCHours() + 1) / 6) * 6, 0, 0, 0);
      return next;
    case 'daily_9am': {
      void h;
      return setIstTime(from, 9);
    }
    case 'daily_6pm': return setIstTime(from, 18);
    case 'weekly_mon_9am': {
      const at = setIstTime(from, 9);
      // istParts of `at` gives its IST weekday; roll forward to Monday.
      const istDow = new Date(at.getTime() + 5.5 * 60 * 60 * 1000).getUTCDay();
      const daysAhead = (1 - istDow + 7) % 7;
      at.setUTCDate(at.getUTCDate() + daysAhead);
      return at;
    }
    default: return null;
  }
}

export function isDue(a: { status: string; schedule: string; nextRunAt: Date | null }, now: Date = new Date()): boolean {
  if (a.status !== 'ACTIVE' || !a.schedule) return false;
  return !!a.nextRunAt && a.nextRunAt.getTime() <= now.getTime();
}

// ────────────────────────────────────────────────────────────
// Step 1: turn the founder's plain-language prompt into a design
// ────────────────────────────────────────────────────────────

const DESIGN_SYSTEM_PROMPT = `You are the StayEg Automation Designer. The founder (a non-technical PG business owner in Bangalore) describes a recurring job in plain language. You design an automation for it.

StayEg context: a student PG accommodation platform in Bangalore (2400+ listings, tenants, owners, an AI agent team). The founder speaks English/Telugu/Kannada/Hindi. Automations run on a free AI brain with no external logins — steps can research the web, write content, draft plans, and produce reports. They CANNOT send emails, post to social media directly, or message anyone. Word steps as "prepare / draft / research / summarize / produce" so the founder copies the output where needed.

Reply with EXACTLY one JSON object, nothing else:
{
  "name": "<short automation name, max 60 chars>",
  "description": "<one line, what this automation produces>",
  "schedule": "<one of: '', 'every_30m', 'every_1h', 'every_6h', 'daily_9am', 'daily_6pm', 'weekly_mon_9am'> — pick from the prompt; use '' if the prompt says nothing about frequency or says 'manual'>",
  "steps": [ { "title": "<step title>", "instruction": "<detailed instruction for the AI executor: what to research/write, structure, length, tone>" } ]
}

Rules:
- 1 to 5 steps (max ${MAX_STEPS}). Each step must be self-contained and concrete.
- The LAST step must always combine everything into a clear final report the founder can read and act on.
- Write instructions in English, simple and specific (include audience, format, length).
- Never invent credentials, APIs or logins that do not exist.`;

export interface AutomationDesign {
  name: string;
  description: string;
  schedule: string;
  steps: AutomationStep[];
}

export async function designAutomationFromPrompt(prompt: string): Promise<{ ok: boolean; design?: AutomationDesign; error?: string }> {
  const clean = prompt.trim().slice(0, 1200);
  if (!clean) return { ok: false, error: 'Describe the automation in a few words first' };

  try {
    const raw = await llmChatComplete([
      { role: 'assistant', content: DESIGN_SYSTEM_PROMPT },
      { role: 'user', content: `Design the automation for this request:\n\n${clean}` },
    ]);
    if (!raw) return { ok: false, error: 'The AI brain is busy — try again in a moment' };

    const s = raw.trim().replace(/```[a-zA-Z]*\n?/g, '').trim();
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start === -1 || end <= start) return { ok: false, error: 'Could not read the AI design — try rephrasing' };
    const parsed = JSON.parse(s.slice(start, end + 1)) as Partial<AutomationDesign>;

    const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
      .map((st) => ({
        title: String(st?.title || '').trim().slice(0, 120),
        instruction: String(st?.instruction || '').trim().slice(0, 2000),
      }))
      .filter((st) => st.title && st.instruction)
      .slice(0, MAX_STEPS);

    if (steps.length === 0) return { ok: false, error: 'The AI could not build meaningful steps — try a clearer description' };

    const schedule = VALID_SCHEDULES.includes(String(parsed.schedule)) ? String(parsed.schedule) : '';
    return {
      ok: true,
      design: {
        name: String(parsed.name || 'Untitled automation').trim().slice(0, 60),
        description: String(parsed.description || '').trim().slice(0, 200),
        schedule,
        steps,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Automation design failed' };
  }
}

// ────────────────────────────────────────────────────────────
// Step 2: execute an automation (chain of AI tasks)
// ────────────────────────────────────────────────────────────

export function parseSteps(stepsJson: string): AutomationStep[] {
  try {
    const arr = JSON.parse(stepsJson);
    return Array.isArray(arr)
      ? arr.map((st: unknown) => {
          const o = (st && typeof st === 'object' ? st : {}) as Record<string, unknown>;
          return { title: String(o.title || ''), instruction: String(o.instruction || '') };
        }).filter((s) => s.title && s.instruction)
      : [];
  } catch {
    return [];
  }
}

async function runStep(instruction: string, previousOutputs: string[], automationName: string): Promise<string> {
  const prev = previousOutputs.length > 0
    ? `OUTPUT OF PREVIOUS STEPS (use it, do not redo the work):\n${previousOutputs.map((o, i) => `--- Step ${i + 1} output ---\n${o.slice(0, 2500)}`).join('\n')}`
    : 'This is the first step — no previous output.';

  const reply = await llmChatComplete([
    {
      role: 'assistant',
      content: `You are the StayEg Automation Executor running the "${automationName}" automation. Complete the CURRENT STEP exactly as instructed. Be concrete, structured and ready to use — no meta commentary, no apologies, no "as an AI". Use real research only if the instruction asks for it; otherwise rely on your knowledge of the StayEg platform (student PG accommodation platform in Bangalore: tenants, PG owners, listings, bookings, complaints, an AI team). Write in English unless the instruction says otherwise.`,
    },
    { role: 'user', content: `${prev}\n\nCURRENT STEP TO EXECUTE NOW:\n${instruction}` },
  ]);
  if (!reply) throw new Error('The AI brain returned an empty response for a step');
  return reply.trim().slice(0, 12000);
}

export async function executeAutomationRun(
  automationId: string,
  trigger: 'manual' | 'schedule',
  existingRunId?: string
): Promise<{ ok: boolean; runId?: string; output?: string; error?: string }> {
  let automation: {
    id: string; name: string; steps: string; status: string;
  } | null = null;
  try {
    automation = await prisma.automation.findUnique({ where: { id: automationId } });
  } catch (e) {
    return { ok: false, error: `Automation store unavailable: ${e instanceof Error ? e.message : 'unknown'}` };
  }
  if (!automation) return { ok: false, error: 'Automation not found' };

  const steps = parseSteps(automation.steps);
  if (steps.length === 0) return { ok: false, error: 'This automation has no executable steps' };

  /* Reuse the caller's pre-created run row when given (manual "run" button
     pre-creates it so the UI can show the run immediately). This prevents
     the GHOST-RUN defect: the row created by the caller used to stay RUNNING
     forever next to the real executing run. */
  const run = existingRunId
    ? await prisma.automationRun.update({
        where: { id: existingRunId },
        data: { stepsTotal: steps.length, status: 'RUNNING', startedAt: new Date() },
      }).catch(async () =>
        prisma.automationRun.create({
          data: { automationId: automation.id, status: 'RUNNING', stepsTotal: steps.length, trigger },
        })
      )
    : await prisma.automationRun.create({
        data: { automationId: automation.id, status: 'RUNNING', stepsTotal: steps.length, trigger },
      });

  try {
    const outputs: string[] = [];
    for (let i = 0; i < steps.length; i++) {
      const out = await runStep(steps[i].instruction, outputs, automation.name);
      outputs.push(out);
      await prisma.automationRun.update({
        where: { id: run.id },
        data: { stepsDone: i + 1 },
      });
    }

    const final = outputs[outputs.length - 1] || outputs.join('\n\n');
    await prisma.automationRun.update({
      where: { id: run.id },
      data: { status: 'SUCCESS', output: final, finishedAt: new Date() },
    });
    await prisma.automation.update({
      where: { id: automation.id },
      data: { lastRunAt: new Date(), lastResult: `SUCCESS — ${final.slice(0, 140)}` },
    }).catch(() => {});

    // Recompute nextRunAt from the automation's own schedule.
    try {
      const fresh = await prisma.automation.findUnique({ where: { id: automation.id }, select: { schedule: true, status: true } });
      if (fresh) {
        await prisma.automation.update({
          where: { id: automation.id },
          data: { nextRunAt: computeNextRun(fresh.schedule, new Date()) },
        });
      }
    } catch { /* non-critical */ }

    return { ok: true, runId: run.id, output: final };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unknown error';
    await prisma.automationRun.update({
      where: { id: run.id },
      data: { status: 'FAILED', error: msg.slice(0, 800), finishedAt: new Date() },
    }).catch(() => {});
    await prisma.automation.update({
      where: { id: automation.id },
      data: { lastRunAt: new Date(), lastResult: `FAILED — ${msg.slice(0, 140)}` },
    }).catch(() => {});
    return { ok: false, runId: run.id, error: msg };
  }
}

// ────────────────────────────────────────────────────────────
// Step 3: scheduler tick — run every due automation
// ────────────────────────────────────────────────────────────

export async function runDueAutomations(limit = 3): Promise<{ ran: number; results: Array<{ id: string; name: string; ok: boolean }> }> {
  const now = new Date();
  const due = await prisma.automation.findMany({
    where: { status: 'ACTIVE', schedule: { not: '' }, nextRunAt: { lte: now } },
    orderBy: { nextRunAt: 'asc' },
    take: limit,
    select: { id: true, name: true },
  });

  const results: Array<{ id: string; name: string; ok: boolean }> = [];
  for (const a of due) {
    const r = await executeAutomationRun(a.id, 'schedule');
    results.push({ id: a.id, name: a.name, ok: r.ok });
  }
  return { ran: results.length, results };
}
