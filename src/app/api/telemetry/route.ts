/**
 * POST /api/telemetry  — record a user-activity event (guests allowed)
 * GET  /api/telemetry  — activity feed (OWNER: own listings' leads/activity,
 *                        ADMIN: everything) — backed by user_activity_telemetry
 *
 * This is the backbone of the "exploring journey" analytics: every PG view,
 * search, interest, visit and booking request lands in `user_activity_telemetry`
 * and rolls up into `v_user_journey_360`.
 *
 * POST is public (guests are tracked with a stable visitor id) so the guest
 * browsing journey is never lost. GET requires OWNER or ADMIN session.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { recordTelemetry } from '@/lib/backend/activity';

const ALLOWED_ACTIONS = new Set([
  'VIEW_PG_DETAIL',
  'SEARCH_PGS',
  'FILTER_PGS',
  'SUBMIT_INTEREST',
  'SUBMIT_VISIT',
  'SUBMIT_BOOKING',
  'SUBMIT_CLAIM',
  'SIGNUP_STARTED',
  'SIGNUP_COMPLETED',
  'LOGIN_SUCCESS',
  'PAGE_VIEW',
  'SHARE_PG',
  'CALL_PG',
  'REVIEW_POSTED',
  'COMMUNITY_POST',
  'FEEDBACK_POSTED',
  'APP_OPEN',
]);

interface TelemetryBody {
  actionType?: string;
  visitorId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  userArea?: string;
  screenName?: string;
  targetPgId?: string;
  targetPgName?: string;
  details?: string;
  latitude?: number;
  longitude?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as TelemetryBody;
    const actionType = (body.actionType || '').trim().toUpperCase();
    if (!actionType || !ALLOWED_ACTIONS.has(actionType)) {
      return NextResponse.json({ error: 'Invalid actionType' }, { status: 400 });
    }

    // Resolve the viewer: authenticated user wins, otherwise guest visitor id
    let userId = '';
    let name: string | null = body.userName || null;
    let email: string | null = body.userEmail || null;
    let phone: string | null = body.userPhone || null;

    const auth = await requireSession(request).catch(() => null);
    const user = auth && 'user' in auth ? auth.user : null;
    if (user?.id) {
      userId = user.id;
      name = name || user.name || null;
      email = email || user.email || null;
    } else {
      const visitorId = (body.visitorId || '').trim().slice(0, 64);
      if (!visitorId) {
        // No identity at all → nothing meaningful to record
        return NextResponse.json({ ok: true, skipped: true });
      }
      userId = `guest-${visitorId}`;
    }

    const ok = await recordTelemetry({
      userId,
      userName: name,
      userEmail: email,
      userPhone: phone,
      userArea: body.userArea || null,
      latitude: typeof body.latitude === 'number' ? body.latitude : null,
      longitude: typeof body.longitude === 'number' ? body.longitude : null,
      actionType,
      screenName: body.screenName || null,
      targetPgId: body.targetPgId || null,
      targetPgName: body.targetPgName || null,
      details: body.details || null,
    });

    return NextResponse.json({ ok });
  } catch (error) {
    console.error('POST /api/telemetry error:', error);
    // Telemetry must never break the client
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; role: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const sp = new URL(request.url).searchParams;
    const limit = Math.min(parseInt(sp.get('limit') || '50', 10) || 50, 200);
    const actionType = (sp.get('actionType') || '').trim();

    // Owners only see events targeting their own PGs; admins see everything.
    let pgIds: string[] | null = null;
    if (user.role === 'OWNER') {
      const { data: grants } = await supabase
        .from('pg_owner_access_grants')
        .select('pg_id')
        .eq('owner_user_id', user.id)
        .eq('is_active', true);
      const { data: ownedPgs } = await supabase.from('pgs').select('id').eq('owner_id', user.id);
      pgIds = Array.from(
        new Set([...(grants || []).map((g) => g.pg_id), ...(ownedPgs || []).map((p) => p.id)])
      );
      if (pgIds.length === 0) return NextResponse.json({ events: [] });
    }

    let query = supabase
      .from('user_activity_telemetry')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (pgIds) query = query.in('target_pg_id', pgIds);
    if (actionType) query = query.eq('action_type', actionType);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ events: data || [] });
  } catch (error) {
    console.error('GET /api/telemetry error:', error);
    return NextResponse.json({ error: 'Failed to load activity' }, { status: 500 });
  }
}
