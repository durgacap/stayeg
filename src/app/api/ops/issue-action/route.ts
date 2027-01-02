/**
 * POST /api/ops/issue-action — founder controls over one SystemIssue.
 *
 * Body: { issueId, action }
 *   - "retry"   → re-open the issue and force a fresh tick (agents try again)
 *   - "resolve" → founder confirms it is handled; stops further auto-work
 *   - "reopen"  → put a resolved/failed issue back into the queue
 *
 * Auth: admin JWT session ONLY (requireAdminAuth).
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { opsDb as prisma } from '@/lib/ops/store';
import { requireAdminAuth } from '@/lib/admin-access';
import { tick, appendWorkLog } from '@/lib/ops/engine';

export const maxDuration = 120;

async function _POSTHandler(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const body = await request.json().catch(() => null);
    const issueId = String(body?.issueId || '');
    const action = String(body?.action || '');
    if (!issueId || !['retry', 'resolve', 'reopen'].includes(action)) {
      return NextResponse.json({ error: 'issueId and a valid action are required' }, { status: 400 });
    }

    const issue = await prisma.systemIssue.findUnique({ where: { id: issueId } });
    if (!issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    let logLine = '';
    if (action === 'resolve') {
      await prisma.systemIssue.update({
        where: { id: issueId },
        data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: 'founder' },
      });
      logLine = 'Founder confirmed this issue is handled — auto-work stopped.';
    } else if (action === 'reopen') {
      await prisma.systemIssue.update({
        where: { id: issueId },
        data: { status: 'OPEN', resolvedAt: null, resolvedBy: '', attempts: issue.attempts + 1 },
      });
      logLine = 'Founder re-opened the issue — the tech team will pick it up on the next tick.';
    } else {
      // retry
      await prisma.systemIssue.update({
        where: { id: issueId },
        data: { status: 'OPEN', resolvedAt: null, resolvedBy: '', attempts: issue.attempts + 1 },
      });
      logLine = 'Founder requested a fresh fix attempt.';
    }

    await appendWorkLog(issueId, 'founder', `Action: ${action}`, logLine);

    let summary = null;
    if (action === 'retry') {
      summary = await tick('manual', true);
    }

    return NextResponse.json({ success: true, message: logLine, summary });
  } catch (error) {
    console.error('POST /api/ops/issue-action error:', error);
    return NextResponse.json({ error: 'Failed to run the action' }, { status: 500 });
  }
}


export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}
