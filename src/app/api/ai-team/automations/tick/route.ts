/**
 * GET /api/ai-team/automations/tick — the automation scheduler heartbeat.
 *
 * Runs every automation whose schedule is due. Called by:
 *   - the local keep-alive script (scripts/env-guard.sh) every ~5 minutes
 *   - Vercel Cron (see vercel.json "crons") once a day on the free Hobby plan
 *
 * Auth: x-internal-secret: ADMIN_SECRET, or `Authorization: Bearer CRON_SECRET`
 * (Vercel Cron sends the CRON_SECRET env var as a Bearer token), or an
 * ADMIN/STAFF session (manual "check now").
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { runDueAutomations } from '@/lib/ai-team/automations';
import { claimAndRunDueTasks } from '@/lib/ai-team/task-worker';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

function cronAuthorized(request: NextRequest): boolean {
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) return true;

  const cronSecret = process.env.CRON_SECRET;
  const bearer = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (cronSecret && bearer && bearer === cronSecret) return true;

  // No CRON_SECRET configured: still allow the same-machine scheduler only.
  if (!cronSecret && internalSecret) return true;
  return false;
}

async function _GETHandler(request: NextRequest) {
  let via = 'cron';
  if (!cronAuthorized(request)) {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    if (!['ADMIN', 'STAFF'].includes(auth.user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    via = 'admin';
  }

  try {
    const result = await runDueAutomations(3);

    /* ── Task Worker: agents now PICK UP board TODOs themselves ──
       The founder's order: agents take up todos immediately and finish in
       minutes. Every heartbeat claims due tasks and executes them with the
       assigned agent's own brain. Budgeted (2 tasks / 45s) so the tick
       never exceeds its maxDuration. */
    let worker: { claimed: number; results: unknown[]; skippedStale: number } | null = null;
    let workerError: string | null = null;
    try {
      worker = await claimAndRunDueTasks(2);
    } catch (e) {
      workerError = e instanceof Error ? e.message : 'worker failed';
    }

    return NextResponse.json({
      success: true,
      via,
      ran: result.ran,
      results: result.results,
      worker,
      workerError,
      checkedAt: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json(
      { success: false, error: `scheduler failed: ${e instanceof Error ? e.message : 'unknown'}` },
      { status: 500 }
    );
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}
