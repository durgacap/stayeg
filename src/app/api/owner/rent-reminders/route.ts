/**
 * POST /api/owner/rent-reminders — send rent reminders to tenants with
 * unpaid rent for a month. In-app notification (USER_NOTIFICATION ledger)
 * + a ready-to-open WhatsApp deep link per tenant in the response.
 *
 * Body: { pgId?, month?: 'YYYY-MM', bookingIds?: string[], force?: boolean }
 * Response: { results: [{ bookingId, userId, name, phone, amount, dueDay, month, whatsappUrl, notified }], sent, skipped }
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { getPgOpsSettings, opsList } from '@/lib/pg-ops';
import { notifyUser, hasRecentNotification } from '@/lib/user-notifications';

const formatCurrency = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

function waLink(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export async function POST(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => ({}));
  const pgId = body?.pgId ? String(body.pgId) : null;
  const month = /^\d{4}-\d{2}$/.test(String(body?.month)) ? String(body.month) : new Date().toISOString().slice(0, 7);
  const force = body?.force === true;
  const bookingIds: string[] = Array.isArray(body?.bookingIds) ? body.bookingIds.map(String) : [];

  if (pgId) {
    const deny = await assertPgOwnership(request, pgId);
    if (deny) return deny;
  }

  // Owner's PG ids
  let pgIds: string[] = [];
  if (pgId) {
    pgIds = [pgId];
  } else {
    const { data: pgs } = await supabase.from('pgs').select('id').eq('owner_id', auth.user.id);
    pgIds = (pgs ?? []).map((p: { id: string }) => p.id);
  }
  if (pgIds.length === 0) return NextResponse.json({ error: 'No PGs found for this owner' }, { status: 400 });

  // Active tenants
  let query = supabase
    .from('bookings')
    .select(`
      id, user_id, pg_id, bed_id, check_in_date,
      user:users(id, name, phone),
      bed:beds(id, bed_number, price, room:rooms(id, room_code)),
      pg:pgs(id, name)
    `)
    .in('pg_id', pgIds)
    .in('status', ['ACTIVE', 'CONFIRMED']);
  if (bookingIds.length > 0) query = query.in('id', bookingIds);

  const { data: bookings, error } = await query;
  if (error) return NextResponse.json({ error: 'Failed to load tenants' }, { status: 500 });

  // Paid rent payments for the target month (scoped to this owner's PGs)
  const { data: pays } = await supabase
    .from('payments')
    .select('user_id, pg_id, amount, status, paid_date, created_at')
    .in('pg_id', pgIds)
    .eq('type', 'RENT')
    .in('status', ['COMPLETED', 'PAID']);
  const paidKeys = new Set(
    (pays ?? [])
      .filter((p: Record<string, unknown>) => String(p.paid_date || p.created_at || '').startsWith(month))
      .map((p: Record<string, unknown>) => `${p.user_id}|${p.pg_id}`)
  );

  // Per-tenant rent overrides (TENANT_RENT_CONFIG ledger, entity_id = bookingId)
  const overrides = await opsList('TENANT_RENT_CONFIG', { ownerId: auth.user.id, limit: 500 });
  const overrideByBooking = new Map(overrides.map((o) => [o.entity_id, o.details]));

  // Per-PG default due day
  const settingsCache = new Map<string, number>();
  const dueDayFor = async (pg: string): Promise<number> => {
    if (!settingsCache.has(pg)) {
      const s = await getPgOpsSettings(pg);
      settingsCache.set(pg, s.rentDueDay);
    }
    return settingsCache.get(pg)!;
  };

  const results: Record<string, unknown>[] = [];
  let sent = 0;
  let skipped = 0;

  for (const b of (bookings ?? []) as Record<string, unknown>[]) {
    const user = b.user as { id: string; name?: string; phone?: string } | null;
    const pg = b.pg as { id: string; name?: string } | null;
    const bed = b.bed as { bed_number?: number; price?: number | null; room?: { room_code?: string } } | null;
    if (!user || !pg) continue;

    if (paidKeys.has(`${user.id}|${pg.id}`)) {
      skipped += 1;
      continue;
    }

    const cfg = overrideByBooking.get(String(b.id)) || {};
    const amount = Number(cfg.rentAmount) > 0
      ? Number(cfg.rentAmount)
      : Number(bed?.price) > 0
        ? Number(bed?.price)
        : 0;
    const dueDay = Number(cfg.rentDueDay) > 0 ? Number(cfg.rentDueDay) : await dueDayFor(pg.id);
    const roomLabel = bed?.room?.room_code ? `${bed.room.room_code}-${bed.bed_number ?? ''}` : '';

    const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const title = `Rent reminder — ${pg.name}`;
    const message = `Hi ${user.name || 'there'}, your rent of ${formatCurrency(amount)} for ${monthLabel} is due on ${dueDay} ${monthLabel.split(' ')[0]}. Please pay at the earliest. Thank you! — StayEg`;

    // Rate-limit duplicates unless forced
    let notified = false;
    if (!force && (await hasRecentNotification(user.id, `rent-reminder-${month}`, 7))) {
      // already reminded within 7 days — still include in the list, no re-send
    } else {
      notified = await notifyUser(user.id, title, message, 'WARNING', {
        kind: `rent-reminder-${month}`,
        pgId: pg.id,
        month,
        amount,
        bookingId: b.id,
      });
      if (notified) sent += 1;
    }

    results.push({
      bookingId: b.id,
      userId: user.id,
      name: user.name || '',
      phone: user.phone || '',
      pgName: pg.name,
      roomLabel,
      amount,
      dueDay,
      month,
      whatsappUrl: user.phone ? waLink(user.phone, message) : null,
      notified,
    });
  }

  // Owner activity trail
  if (sent > 0) {
    try {
      await supabase.from('activity_log').insert({
        owner_id: auth.user.id,
        action: 'RENT_REMINDER_SENT',
        entity_type: 'RENT_REMINDER',
        entity_id: month,
        details: JSON.stringify({ month, sent, skipped, pgIds }),
      });
    } catch { /* non-fatal */ }
  }

  return NextResponse.json({ success: true, month, results, sent, skipped });
}
