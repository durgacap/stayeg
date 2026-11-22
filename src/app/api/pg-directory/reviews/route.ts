/**
 * GET  /api/pg-directory/reviews?directoryId=<id> — reviews for a directory PG
 * POST /api/pg-directory/reviews — write a review (JWT required)
 * PUT  /api/pg-directory/reviews — mark review helpful {reviewId}
 *
 * Stored in activity_log ledger (entity_type=PG_DIRECTORY_REVIEW).
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { fetchDirectoryReviews, ledgerFetch, ledgerInsert, ledgerUpdateDetails } from '@/lib/directory-ledger';

export async function GET(request: NextRequest) {
  try {
    const sp = new URL(request.url).searchParams;
    const directoryId = (sp.get('directoryId') || '').trim();
    if (!directoryId) return NextResponse.json({ error: 'directoryId is required' }, { status: 400 });
    const reviews = await fetchDirectoryReviews(directoryId, 40);
    const agg = {
      count: reviews.length,
      avg: reviews.length > 0 ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : 0,
      breakdown: [5, 4, 3, 2, 1].map((star) => ({
        star,
        count: reviews.filter((r) => Math.round(r.rating) === star).length,
      })),
    };
    return NextResponse.json({ reviews, agg });
  } catch (error) {
    console.error('GET /api/pg-directory/reviews error:', error);
    return NextResponse.json({ error: 'Failed to load reviews' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; name?: string; email: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await request.json()) as { directoryId?: string; rating?: number; title?: string; body?: string };
    const directoryId = (body.directoryId || '').trim();
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 0)));
    if (!directoryId) return NextResponse.json({ error: 'directoryId is required' }, { status: 400 });
    if (!rating) return NextResponse.json({ error: 'Rating (1-5) is required' }, { status: 400 });
    const title = (body.title || '').trim().slice(0, 120);
    const text = (body.body || '').trim().slice(0, 1200);
    if (!text && !title) return NextResponse.json({ error: 'Review text is required' }, { status: 400 });

    // One review per user per listing — replace previous
    const existing = await ledgerFetch('PG_DIRECTORY_REVIEW', { entityId: directoryId, userId: user.id, limit: 5 });
    if (existing.length > 0) {
      await ledgerUpdateDetails(existing[0].id, {
        rating,
        title,
        body: text,
        userName: user.name || existing[0].details.userName || 'StayEg Member',
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, reviewId: existing[0].id, updated: true });
    }

    const inserted = await ledgerInsert('PG_DIRECTORY_REVIEW', directoryId, {
      userId: user.id,
      userName: user.name || 'StayEg Member',
      rating,
      title,
      body: text,
      helpfulCount: 0,
    });
    if (!inserted) return NextResponse.json({ error: 'Failed to save review' }, { status: 500 });
    return NextResponse.json({ ok: true, reviewId: inserted.id });
  } catch (error) {
    console.error('POST /api/pg-directory/reviews error:', error);
    return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    // SECURITY FIX (v2.1): helpful-votes previously required no auth — an
    // anonymous caller could inflate counts unthrottled.
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;
    const body = (await request.json()) as { reviewId?: string };
    const reviewId = (body.reviewId || '').trim();
    if (!reviewId) return NextResponse.json({ error: 'reviewId is required' }, { status: 400 });
    const rows = await ledgerFetch('PG_DIRECTORY_REVIEW', { limit: 500 });
    const row = rows.find((r) => r.id === reviewId);
    if (!row) return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    const next = Number(row.details.helpfulCount || 0) + 1;
    await ledgerUpdateDetails(reviewId, { helpfulCount: next });
    return NextResponse.json({ ok: true, helpfulCount: next });
  } catch (error) {
    console.error('PUT /api/pg-directory/reviews error:', error);
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}
