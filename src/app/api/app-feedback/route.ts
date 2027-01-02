/**
 * POST /api/app-feedback — app feedback & suggestions from users
 * GET  /api/app-feedback — my feedback history (JWT required)
 *
 * The StayEg team collects user responses about the app and upcoming
 * initiatives (community, payments, updates). Stored in the activity_log
 * ledger (entity_type=APP_FEEDBACK, entity_id=<userId or 'GUEST'>).
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { ledgerFetch, ledgerInsert } from '@/lib/directory-ledger';
import { notifyUser } from '@/lib/user-notifications';

const CATEGORIES = ['GENERAL', 'BUG', 'FEATURE_REQUEST', 'COMMUNITY', 'PAYMENTS', 'APP_UPDATES', 'UX_DESIGN'] as const;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      category?: string;
      rating?: number;
      message?: string;
      name?: string;
      email?: string;
      wantsUpdates?: boolean;
    };

    const message = (body.message || '').trim().slice(0, 2000);
    if (!message) return NextResponse.json({ error: 'Please write your feedback' }, { status: 400 });

    const category = (CATEGORIES as readonly string[]).includes(body.category || '') ? body.category! : 'GENERAL';
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 0)));

    // Optional session
    let userId: string | null = null;
    let userRole = 'GUEST';
    let userName = (body.name || '').trim().slice(0, 80);
    let userEmail = (body.email || '').trim().slice(0, 120).toLowerCase();
    const auth = await requireSession(request).catch(() => ({ user: null }) as never);
    const user = (auth as { user?: { id?: string; name?: string; email?: string; role?: string } | null }).user || null;
    if (user?.id) {
      userId = user.id;
      if (user.role) userRole = String(user.role).toUpperCase();
      if (!userName) userName = user.name || '';
      if (!userEmail) userEmail = user.email || '';
    }

    const inserted = await ledgerInsert('APP_FEEDBACK', userId || 'GUEST', {
      userId,
      userRole,
      userName: userName || 'Anonymous',
      userEmail,
      category,
      rating: rating || null,
      message,
      wantsUpdates: body.wantsUpdates !== false,
      status: 'NEW',
      submittedAt: new Date().toISOString(),
    });
    if (!inserted) return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });

    // Structured dual-write → app_feature_feedbacks (product analytics table)
    try {
      const { supabaseAdmin } = await import('@/lib/supabase');
      const { safeId } = await import('@/lib/backend/activity');
      await supabaseAdmin.from('app_feature_feedbacks').insert({
        id: safeId('fb', inserted.id),
        user_name: userName || 'Anonymous',
        user_role: userRole,
        feature_category: category,
        rating: rating || 5,
        feedback_text: message,
        city: 'Bengaluru',
        user_id: userId || 'guest-user',
        user_email: userEmail || null,
        user_phone: null,
        area: 'Bengaluru',
      });
    } catch (e) {
      console.error('app-feedback structured dual-write failed (non-fatal):', e);
    }

    // Thank-you notification for logged-in users
    if (userId) {
      await notifyUser(userId, 'Feedback received — thank you!', 'Thanks for helping StayEg improve. Our product team reviews every response and the most requested features ship first.', 'INFO', { kind: 'FEEDBACK' });
    }

    return NextResponse.json({ ok: true, feedbackId: inserted.id });
  } catch (error) {
    console.error('POST /api/app-feedback error:', error);
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = await ledgerFetch('APP_FEEDBACK', { userId: user.id, limit: 50 });
  const feedback = rows.map((r) => ({
    id: r.id,
    category: String(r.details.category || 'GENERAL'),
    rating: r.details.rating ? Number(r.details.rating) : null,
    message: String(r.details.message || ''),
    status: String(r.details.status || 'NEW'),
    createdAt: r.created_at,
  }));
  return NextResponse.json({ feedback });
}
