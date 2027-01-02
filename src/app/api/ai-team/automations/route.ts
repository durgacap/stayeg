/**
 * /api/ai-team/automations — the founder's n8n-style automation builder.
 *
 * GET    → list automations + recent runs
 * POST   { prompt }                            → AI designs + saves an automation
 *        { name, description, steps[], schedule } → save a hand-made automation
 * PATCH  { id, action: 'pause' | 'resume' | 'run' | 'schedule' } → control
 * DELETE ?id=...                               → remove an automation
 *
 * Auth: ADMIN/STAFF JWT session, or x-internal-secret: ADMIN_SECRET
 * (Telegram bridge / scheduler on this machine).
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse, after } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { prisma } from '@/lib/ai-team/store';
import {
  designAutomationFromPrompt,
  executeAutomationRun,
  computeNextRun,
  parseSteps,
  SCHEDULE_LABELS,
  MAX_STEPS,
  type AutomationStep,
} from '@/lib/ai-team/automations';

export const maxDuration = 60;

const VALID_SCHEDULES = Object.keys(SCHEDULE_LABELS);

async function authorize(request: NextRequest): Promise<{ ok: true; actor: string } | { ok: false; status: number; message: string }> {
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) {
    return { ok: true, actor: 'scheduler' };
  }
  const auth = await requireSession(request);
  if ('error' in auth) return { ok: false, status: 401, message: 'Authentication required' };
  if (!['ADMIN', 'STAFF'].includes(auth.user.role)) {
    return { ok: false, status: 403, message: 'Only the founder and admins can manage automations' };
  }
  return { ok: true, actor: auth.user.name || auth.user.email || 'founder' };
}

type AutomationRow = {
  id: string; name: string; description: string; prompt: string; steps: string;
  schedule: string; status: string; lastRunAt: Date | null; nextRunAt: Date | null;
  lastResult: string; createdBy: string; createdAt: Date;
  runs: Array<{
    id: string; status: string; output: string; error: string | null;
    stepsDone: number; stepsTotal: number; trigger: string; startedAt: Date; finishedAt: Date | null;
  }>;
};

function serializeAutomation(a: AutomationRow) {
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    prompt: a.prompt,
    steps: parseSteps(a.steps),
    schedule: a.schedule,
    scheduleLabel: SCHEDULE_LABELS[a.schedule] || 'Manual (Run now)',
    status: a.status,
    lastRunAt: a.lastRunAt,
    nextRunAt: a.nextRunAt,
    lastResult: a.lastResult,
    createdBy: a.createdBy,
    createdAt: a.createdAt,
    runs: a.runs.map((r) => ({
      id: r.id,
      status: r.status,
      output: r.output,
      error: r.error,
      stepsDone: r.stepsDone,
      stepsTotal: r.stepsTotal,
      trigger: r.trigger,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
    })),
  };
}

async function _GETHandler(request: NextRequest) {
  const authz = await authorize(request);
  if (!authz.ok) return NextResponse.json({ error: authz.message }, { status: authz.status });

  try {
    const rows = await prisma.automation.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { runs: { orderBy: { startedAt: 'desc' }, take: 5 } },
    });
    return NextResponse.json({
      automations: rows.map(serializeAutomation),
      schedules: SCHEDULE_LABELS,
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Automation store unavailable: ${e instanceof Error ? e.message : 'unknown'}` },
      { status: 500 }
    );
  }
}

async function _POSTHandler(request: NextRequest) {
  const authz = await authorize(request);
  if (!authz.ok) return NextResponse.json({ error: authz.message }, { status: authz.status });

  const body = await request.json().catch(() => null);

  // Mode 1: the founder gave a plain-language prompt — AI designs it.
  const prompt = String(body?.prompt || '').trim();
  if (prompt) {
    const designed = await designAutomationFromPrompt(prompt);
    if (!designed.ok || !designed.design) {
      return NextResponse.json({ error: designed.error || 'Could not design the automation' }, { status: 400 });
    }
    const d = designed.design;
    const created = await prisma.automation.create({
      data: {
        name: d.name,
        description: d.description,
        prompt: prompt.slice(0, 1200),
        steps: JSON.stringify(d.steps),
        schedule: d.schedule,
        status: 'ACTIVE',
        nextRunAt: computeNextRun(d.schedule, new Date()),
        createdBy: authz.actor,
      },
    });
    return NextResponse.json({
      success: true,
      designed: true,
      automation: serializeAutomation({ ...created, runs: [] }),
    });
  }

  // Mode 2: hand-made automation (advanced).
  const name = String(body?.name || '').trim().slice(0, 60);
  const description = String(body?.description || '').trim().slice(0, 200);
  const schedule = String(body?.schedule || '');
  const rawSteps = Array.isArray(body?.steps) ? body.steps : [];
  const steps: AutomationStep[] = rawSteps
    .map((st: unknown) => {
      const o = (st && typeof st === 'object' ? st : {}) as Record<string, unknown>;
      return { title: String(o.title || '').trim().slice(0, 120), instruction: String(o.instruction || '').trim().slice(0, 2000) };
    })
    .filter((s: AutomationStep) => s.title && s.instruction)
    .slice(0, MAX_STEPS);

  if (!name || steps.length === 0) {
    return NextResponse.json(
      { error: 'Provide either a prompt (AI designs it) or a name plus 1-5 steps' },
      { status: 400 }
    );
  }
  if (!VALID_SCHEDULES.includes(schedule)) {
    return NextResponse.json({ error: `schedule must be one of: ${VALID_SCHEDULES.join(', ')}` }, { status: 400 });
  }

  const created = await prisma.automation.create({
    data: {
      name,
      description,
      prompt: '',
      steps: JSON.stringify(steps),
      schedule,
      status: 'ACTIVE',
      nextRunAt: computeNextRun(schedule, new Date()),
      createdBy: authz.actor,
    },
  });
  return NextResponse.json({ success: true, designed: false, automation: serializeAutomation({ ...created, runs: [] }) });
}

async function _PATCHHandler(request: NextRequest) {
  const authz = await authorize(request);
  if (!authz.ok) return NextResponse.json({ error: authz.message }, { status: authz.status });

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  const action = String(body?.action || '');
  if (!id || !action) return NextResponse.json({ error: 'id and action are required' }, { status: 400 });

  let automation: AutomationRow | null = null;
  try {
    automation = await prisma.automation.findUnique({
      where: { id },
      include: { runs: { orderBy: { startedAt: 'desc' }, take: 5 } },
    });
  } catch (e) {
    return NextResponse.json({ error: `Automation store unavailable: ${e instanceof Error ? e.message : 'unknown'}` }, { status: 500 });
  }
  if (!automation) return NextResponse.json({ error: 'Automation not found' }, { status: 404 });

  if (action === 'pause') {
    const updated = await prisma.automation.update({ where: { id }, data: { status: 'PAUSED', nextRunAt: null } });
    return NextResponse.json({ success: true, message: 'Automation paused', automation: serializeAutomation({ ...updated, runs: automation.runs }) });
  }
  if (action === 'resume') {
    const updated = await prisma.automation.update({
      where: { id },
      data: { status: 'ACTIVE', nextRunAt: computeNextRun(automation.schedule, new Date()) },
    });
    return NextResponse.json({ success: true, message: 'Automation resumed', automation: serializeAutomation({ ...updated, runs: automation.runs }) });
  }
  if (action === 'schedule') {
    const schedule = String(body?.schedule || '');
    if (!VALID_SCHEDULES.includes(schedule)) {
      return NextResponse.json({ error: `schedule must be one of: ${VALID_SCHEDULES.join(', ')}` }, { status: 400 });
    }
    const updated = await prisma.automation.update({
      where: { id },
      data: { schedule, nextRunAt: computeNextRun(schedule, new Date()) },
    });
    return NextResponse.json({ success: true, message: 'Schedule updated', automation: serializeAutomation({ ...updated, runs: automation.runs }) });
  }
  if (action === 'run') {
    const run = await prisma.automationRun.create({
      data: { automationId: id, status: 'RUNNING', stepsTotal: parseSteps(automation.steps).length, trigger: 'manual' },
    });
    after(async () => {
      try {
        // Pass the pre-created run row so this is the run that actually
        // executes — previously a SECOND row was created and this one
        // stayed RUNNING forever (ghost runs in the history).
        await executeAutomationRun(id, 'manual', run.id);
      } catch (e) {
        console.error('automation background run failed:', e);
      }
    });
    return NextResponse.json({
      success: true,
      message: 'Run started — it usually finishes within a minute',
      runId: run.id,
    });
  }
  return NextResponse.json({ error: 'Unknown action (use pause, resume, run or schedule)' }, { status: 400 });
}

async function _DELETEHandler(request: NextRequest) {
  const authz = await authorize(request);
  if (!authz.ok) return NextResponse.json({ error: authz.message }, { status: authz.status });

  const id = new URL(request.url).searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
  try {
    await prisma.automation.delete({ where: { id } });
    return NextResponse.json({ success: true, message: 'Automation deleted' });
  } catch {
    return NextResponse.json({ error: 'Automation not found' }, { status: 404 });
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}

export async function PATCH(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PATCHHandler(request));
}

export async function DELETE(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _DELETEHandler(request));
}
