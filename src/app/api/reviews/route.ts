/**
 * GET/POST/PATCH /api/reviews — PG reviews, stored in the activity_log
 * LEDGER (entity_type = 'PG_REVIEW', entity_id = pg id).
 *
 * WHY THE LEDGER: this Supabase project has no SQL/DDL access from the app,
 * and the dedicated `reviews` table does not exist (PostgREST 404). The
 * ledger is the project's established persistent store (same pattern as
 * notifications, claims, polls, feedback) — it survives restarts AND works
 * on Vercel serverless, unlike any local file. Migration 004/005 SQL remains
 * available in supabase/migrations/ for the founder to run manually if a
 * dedicated table is ever wanted.
 *
 * Response shapes are IDENTICAL to the previous table-backed version so the
 * tenant ratings-and-reviews UI keeps working unchanged:
 *   GET   -> [{ id, pg_id, user_id, rating, cleanliness, safety,
 *               value_for_money, amenities, management, comment,
 *               helpful_count, is_flagged, created_at, users: {name, avatar} }]
 *   POST  -> { success: true, review: { id, created_at } }  (409 duplicate)
 *   PATCH -> { success: true, review: { id, helpful_count } }
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ledgerInsert, ledgerFetch, ledgerGetById, ledgerUpdateDetails } from '@/lib/directory-ledger';

interface ReviewDetails {
  userId: string;
  rating: number;
  cleanliness: number;
  safety: number;
  valueForMoney: number;
  amenities: number;
  management: number;
  comment: string;
  helpfulCount?: number;
  isFlagged?: boolean;
}

function clampRating(v: unknown): number {
  const n = Math.round(Number(v) || 0);
  return Math.min(5, Math.max(1, n));
}

/* Recompute the PG aggregate (rating / total_reviews) from ledger reviews.
   Replaces the old SQL trigger. Never blocks the request on failure. */
async function refreshPgAggregate(pgId: string): Promise<void> {
  try {
    const rows = await ledgerFetch('PG_REVIEW', { entityId: pgId, limit: 1000 });
    if (rows.length > 0) {
      const avg =
        rows.reduce((sum, r) => sum + Number(r.details.rating || 0), 0) / rows.length;
      await supabaseAdmin
        .from('pgs')
        .update({
          rating: Math.round(avg * 10) / 10,
          total_reviews: rows.length,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pgId);
    }
  } catch (e) {
    console.warn('refreshPgAggregate failed (non-fatal):', e instanceof Error ? e.message : e);
  }
}

async function hydrateAuthors(
  rows: { details: Record<string, unknown> }[]
): Promise<Map<string, { name: string; avatar: string | null }>> {
  const map = new Map<string, { name: string; avatar: string | null }>();
  const ids = Array.from(
    new Set(rows.map((r) => String(r.details.userId || '')).filter(Boolean))
  ).slice(0, 60);
  if (ids.length === 0) return map;
  const { data } = await supabaseAdmin
    .from('users')
    .select('id, name, avatar')
    .in('id', ids);
  for (const u of (data as { id: string; name: string; avatar: string | null }[]) || []) {
    map.set(u.id, { name: u.name || 'Anonymous User', avatar: u.avatar || null });
  }
  return map;
}

// GET /api/reviews?pgId=xxx — List reviews for a PG
export async function GET(request: NextRequest) {
  try {
    const pgId = request.nextUrl.searchParams.get('pgId');
    if (!pgId) {
      return NextResponse.json({ error: 'pgId is required' }, { status: 400 });
    }

    const rows = await ledgerFetch('PG_REVIEW', { entityId: pgId, limit: 50 });
    const authors = await hydrateAuthors(rows);

    const data = rows.map((r) => {
      const d = r.details as Partial<ReviewDetails>;
      const author = authors.get(String(d.userId || ''));
      return {
        id: r.id,
        pg_id: r.entity_id,
        user_id: d.userId || null,
        rating: Number(d.rating || 0),
        cleanliness: Number(d.cleanliness || 0),
        safety: Number(d.safety || 0),
        value_for_money: Number(d.valueForMoney || 0),
        amenities: Number(d.amenities || 0),
        management: Number(d.management || 0),
        comment: String(d.comment || ''),
        helpful_count: Number(d.helpfulCount || 0),
        is_flagged: d.isFlagged === true,
        created_at: r.created_at,
        users: author ? { name: author.name, avatar: author.avatar } : null,
      };
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// POST /api/reviews — Create a review (auth required)
export async function POST(request: NextRequest) {
  try {
    // Auth guard: require login to post reviews
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { pgId, rating, cleanliness, safety, valueForMoney, amenities, management, comment } = body;

    if (!pgId || !rating || !comment) {
      return NextResponse.json(
        { error: 'pgId, rating, and comment are required' },
        { status: 400 }
      );
    }

    if (Number(rating) < 1 || Number(rating) > 5) {
      return NextResponse.json({ error: 'Rating must be 1-5' }, { status: 400 });
    }

    // Force userId to authenticated user
    const reviewUserId = String(authResult.user.id);

    // One review per user per PG (replaces the old DB unique constraint)
    const existing = await ledgerFetch('PG_REVIEW', { entityId: pgId, limit: 500 });
    if (existing.some((r) => String(r.details.userId || '') === reviewUserId)) {
      return NextResponse.json({ error: 'You have already reviewed this PG' }, { status: 409 });
    }

    const details: ReviewDetails = {
      userId: reviewUserId,
      rating: clampRating(rating),
      cleanliness: clampRating(cleanliness),
      safety: clampRating(safety),
      valueForMoney: clampRating(valueForMoney),
      amenities: clampRating(amenities),
      management: clampRating(management),
      comment: String(comment).trim().slice(0, 2000),
      helpfulCount: 0,
      isFlagged: false,
    };

    const inserted = await ledgerInsert('PG_REVIEW', String(pgId), details);
    if (!inserted) {
      return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
    }

    // Update the PG aggregate (old SQL trigger equivalent) — non-fatal.
    await refreshPgAggregate(String(pgId));

    return NextResponse.json(
      { success: true, review: { id: inserted.id, created_at: new Date().toISOString() } },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// PATCH /api/reviews — Mark review as helpful (accepts id from body)
export async function PATCH(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ error: 'Review ID required' }, { status: 400 });
    }

    const row = await ledgerGetById(String(id));
    if (!row || row.entity_type !== 'PG_REVIEW') {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const increment = action === 'unhelpful' ? -1 : 1;
    const newCount = Math.max(Number(row.details.helpfulCount || 0) + increment, 0);

    const ok = await ledgerUpdateDetails(String(id), { helpfulCount: newCount });
    if (!ok) {
      return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }

    return NextResponse.json({ success: true, review: { id: String(id), helpful_count: newCount } });
  } catch (error) {
    console.error('PATCH /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
