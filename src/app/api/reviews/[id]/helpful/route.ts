/**
 * PATCH /api/reviews/[id]/helpful — Mark review as helpful (requires login).
 * Reviews live in the activity_log ledger (entity_type='PG_REVIEW'); the
 * [id] is the ledger row id. Same response shape as before.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { ledgerGetById, ledgerUpdateDetails } from '@/lib/directory-ledger';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    const { id: reviewId } = await params;

    if (!reviewId) {
      return NextResponse.json({ error: 'Review ID required' }, { status: 400 });
    }

    const row = await ledgerGetById(String(reviewId));
    if (!row || row.entity_type !== 'PG_REVIEW') {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const newCount = Number(row.details.helpfulCount || 0) + 1;
    const ok = await ledgerUpdateDetails(String(reviewId), { helpfulCount: newCount });
    if (!ok) {
      return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }

    return NextResponse.json({ success: true, review: { id: String(reviewId), helpful_count: newCount } });
  } catch (error) {
    console.error('PATCH /api/reviews/[id]/helpful error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
