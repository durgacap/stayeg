/**
 * GET /api/ops/status — the dashboard feed for the Autonomous Tech Team.
 *
 * Returns the latest health-check run (every system + status + latency),
 * all SystemIssues with their agent work logs, and counters.
 *
 * Auth: admin JWT session ONLY (requireAdminAuth).
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-access';
import { opsSnapshot } from '@/lib/ops/engine';

async function _GETHandler(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const snapshot = await opsSnapshot();
    return NextResponse.json({ success: true, ...snapshot });
  } catch (error) {
    console.error('GET /api/ops/status error:', error);
    return NextResponse.json({ error: 'Failed to load ops status' }, { status: 500 });
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}
