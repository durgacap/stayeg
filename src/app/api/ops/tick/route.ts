/**
 * POST /api/ops/tick — one cycle of the Autonomous Tech Team.
 *
 * Runs every health check, opens/updates issues for failures, applies the
 * safe built-in remedies (if the founder's Auto-Fix switch is ON), escalates
 * the rest to the CTO diagnosis, applies verified patches, and records the
 * run. Safe to call as often as wanted — it self-throttles to one run/45s.
 *
 * Auth: admin JWT session OR `x-internal-secret` (the keep-alive scheduler
 * on this machine calls it every few minutes).
 *
 * Body (optional): { force?: boolean }
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret } from '@/lib/api-auth';
import { tick } from '@/lib/ops/engine';

export const maxDuration = 120;

async function _POSTHandler(request: NextRequest) {
  const authError = await requireAdminSecret(request);
  if (authError) return authError;

  try {
    const body = await request.json().catch(() => ({}));
    const force = body?.force === true;
    const summary = await tick(force ? 'manual' : 'scheduler', force);
    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    console.error('POST /api/ops/tick error:', error);
    return NextResponse.json({ success: false, error: 'Ops tick failed' }, { status: 500 });
  }
}


export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}
