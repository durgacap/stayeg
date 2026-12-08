/**
 * GET /api/owner/ops-settings?pgId=... — per-PG operations settings
 * PUT /api/owner/ops-settings { pgId, ...patch }      — update settings
 *
 * Backed by the activity_log ledger (entity_type PG_OPS_SETTINGS) — the
 * project has no DDL access, so configs live in the generic ledger.
 *
 * Settings include: tenant onboarding approval mode (auto-approve vs manual),
 * rent due day + reminder lead days, WiFi credentials for tenants, house
 * rules, notice period, check-in/out times.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { getPgOpsSettings, upsertPgOpsSettings } from '@/lib/pg-ops';

export async function GET(request: NextRequest) {
  // Tenant resident read: WiFi, house rules & timings for the PG they actively stay in.
  // Only residents with an ACTIVE/CONFIRMED booking can read these — and only the
  // resident-relevant subset (no approval toggles).
  const tenantView = new URL(request.url).searchParams.get('tenantView') === '1';
  if (tenantView) {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    const { data: bookings } = await supabase
      .from('bookings')
      .select('pg_id')
      .eq('user_id', auth.user.id)
      .in('status', ['ACTIVE', 'CONFIRMED'])
      .limit(1);
    const pgId = (bookings?.[0] as { pg_id?: string } | undefined)?.pg_id;
    if (!pgId) return NextResponse.json({ settings: null });
    const s = await getPgOpsSettings(pgId);
    return NextResponse.json({
      settings: {
        wifiName: s.wifiName,
        wifiPassword: s.wifiPassword,
        wifiNotes: s.wifiNotes,
        houseRules: s.houseRules,
        noticePeriodDays: s.noticePeriodDays,
        checkInTime: s.checkInTime,
        checkOutTime: s.checkOutTime,
        rentDueDay: s.rentDueDay,
      },
    });
  }

  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const pgId = new URL(request.url).searchParams.get('pgId');
  if (!pgId) return NextResponse.json({ error: 'pgId is required' }, { status: 400 });

  const deny = await assertPgOwnership(request, pgId);
  if (deny) return deny;

  const settings = await getPgOpsSettings(pgId);
  return NextResponse.json({ settings });
}

export async function PUT(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body?.pgId) return NextResponse.json({ error: 'pgId is required' }, { status: 400 });

  const deny = await assertPgOwnership(request, String(body.pgId));
  if (deny) return deny;

  const patch: Record<string, unknown> = {};
  if (typeof body.autoApprove === 'boolean') patch.autoApprove = body.autoApprove;
  if (Number(body.rentDueDay) >= 1 && Number(body.rentDueDay) <= 28) patch.rentDueDay = Number(body.rentDueDay);
  if (Number(body.reminderDaysBefore) >= 0 && Number(body.reminderDaysBefore) <= 20) patch.reminderDaysBefore = Number(body.reminderDaysBefore);
  if (typeof body.wifiName === 'string') patch.wifiName = body.wifiName.slice(0, 120);
  if (typeof body.wifiPassword === 'string') patch.wifiPassword = body.wifiPassword.slice(0, 120);
  if (typeof body.wifiNotes === 'string') patch.wifiNotes = body.wifiNotes.slice(0, 300);
  if (typeof body.houseRules === 'string') patch.houseRules = body.houseRules.slice(0, 4000);
  if (Number(body.noticePeriodDays) >= 0 && Number(body.noticePeriodDays) <= 90) patch.noticePeriodDays = Number(body.noticePeriodDays);
  if (typeof body.checkInTime === 'string') patch.checkInTime = body.checkInTime.slice(0, 20);
  if (typeof body.checkOutTime === 'string') patch.checkOutTime = body.checkOutTime.slice(0, 20);

  const settings = await upsertPgOpsSettings(String(body.pgId), auth.user.id, patch);
  return NextResponse.json({ success: true, settings });
}
