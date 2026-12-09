import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { opsList, opsInsert, opsReplaceDetails, getPgOpsSettings } from '@/lib/pg-ops';
import { notifyUser } from '@/lib/user-notifications';
import { ensureMonthRentRecord } from '@/lib/rent';

// In Supabase, tenants are users with bookings in a PG.
// This route is the owner's tenant-management source of truth:
// bookings + users + beds + rooms + pgs + KYC state + per-tenant rent config
// (amount / due day overrides) + owner notes (tenant_notes) + rent history.

function deriveKycStatus(user: Record<string, unknown>, kycRow: Record<string, unknown> | null | undefined): string {
  const structured = kycRow?.kyc_status;
  if (structured && structured !== 'NOT_STARTED') return String(structured);
  const usersKyc = user.kyc_status;
  if (usersKyc && usersKyc !== 'NOT_SUBMITTED' && usersKyc !== 'NOT_STARTED') return String(usersKyc);
  if (user.aadhaar_number) return 'PENDING';
  return 'NOT_STARTED';
}

async function upsertTenantNote(ownerId: string, booking: { id: string; user_id: string; pg_id: string }, note: string) {
  const { data: existing } = await supabase
    .from('tenant_notes')
    .select('id')
    .eq('booking_id', booking.id)
    .limit(1)
    .single();
  if (existing) {
    await supabase.from('tenant_notes').update({ note, updated_at: new Date().toISOString() }).eq('id', (existing as { id: string }).id);
  } else {
    await supabase.from('tenant_notes').insert({
      owner_id: ownerId,
      tenant_id: booking.user_id,
      booking_id: booking.id,
      pg_id: booking.pg_id,
      note,
    });
  }
}

async function upsertRentConfig(ownerId: string, bookingId: string, patch: { rentAmount?: number; rentDueDay?: number }) {
  const rows = await opsList('TENANT_RENT_CONFIG', { ownerId, entityId: bookingId, limit: 1 });
  const details: Record<string, unknown> = { ...patch, updatedAt: new Date().toISOString() };
  if (rows[0]) {
    await opsReplaceDetails(rows[0].id, ownerId, { ...rows[0].details, ...details });
  } else {
    await opsInsert('TENANT_RENT_CONFIG', bookingId, ownerId, null, details);
  }
}

/** Next follow-up reminder per tenant (kept in the ops ledger). */
async function upsertFollowUp(ownerId: string, bookingId: string, followUpDate: string, followUpNote: string) {
  const rows = await opsList('TENANT_FOLLOWUP', { ownerId, entityId: bookingId, limit: 1 });
  const details: Record<string, unknown> = {
    followUpDate,
    followUpNote,
    updatedAt: new Date().toISOString(),
  };
  if (rows[0]) {
    await opsReplaceDetails(rows[0].id, ownerId, { ...rows[0].details, ...details });
  } else {
    await opsInsert('TENANT_FOLLOWUP', bookingId, ownerId, null, details);
  }
}

/** Create the current-month PENDING rent record for a tenant (idempotent). */
async function createMonthlyRentIfMissing(userId: string, pgId: string, bookingId: string) {
  try {
    const cfg = (await opsList('TENANT_RENT_CONFIG', { ownerId: (await getOwnerOfPg(pgId)) || '', entityId: bookingId, limit: 1 }))[0]?.details || {};
    let amount = Number(cfg.rentAmount) > 0 ? Number(cfg.rentAmount) : 0;
    let dueDay = Number(cfg.rentDueDay) > 0 ? Number(cfg.rentDueDay) : (await getPgOpsSettings(pgId)).rentDueDay;
    if (!amount) {
      // Resolve rent from the booking's bed price
      const { data: bk } = await supabase
        .from('bookings')
        .select('bed:beds(price)')
        .eq('id', bookingId)
        .single();
      const bedPrice = (bk as unknown as { bed?: { price?: number } | null })?.bed?.price;
      amount = Number(bedPrice) > 0 ? Number(bedPrice) : 0;
    }
    if (amount > 0) {
      await ensureMonthRentRecord({ userId, pgId, amount, dueDay });
    }
  } catch (e) {
    console.error('createMonthlyRentIfMissing failed (non-fatal):', e);
  }
}

async function getOwnerOfPg(pgId: string): Promise<string | null> {
  const { data: pg } = await supabase.from('pgs').select('owner_id').eq('id', pgId).single();
  return (pg as { owner_id?: string } | null)?.owner_id || null;
}

// GET /api/tenants?ownerId=...&pgId=...&roomId=...&status=...&month=YYYY-MM
export async function GET(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can list tenants
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const ownerId = searchParams.get('ownerId');
    const pgId = searchParams.get('pgId');
    const roomId = searchParams.get('roomId');
    const status = searchParams.get('status');
    const month = /^\d{4}-\d{2}$/.test(String(searchParams.get('month'))) ? String(searchParams.get('month')) : new Date().toISOString().slice(0, 7);

    if (!ownerId) {
      return NextResponse.json({ error: 'ownerId is required' }, { status: 400 });
    }

    // OWNER can only view tenants for their own PGs; ADMIN can view any
    if (authResult.user.role === 'OWNER' && ownerId !== authResult.user.id) {
      return NextResponse.json({ error: 'Forbidden: can only view tenants for your own PGs' }, { status: 403 });
    }

    // Get all PG IDs for this owner
    let pgIds: string[] = [];
    if (pgId) {
      // SECURITY: verify the requested PG belongs to the caller
      const deny = await assertPgOwnership(request, pgId);
      if (deny) return deny;
      pgIds = [pgId];
    } else {
      const { data: pgs } = await supabase
        .from('pgs')
        .select('id')
        .eq('owner_id', ownerId);
      pgIds = (pgs ?? []).map((p: { id: string }) => p.id);
    }

    if (pgIds.length === 0) {
      return NextResponse.json([]);
    }

    // Resolve requested booking statuses.
    // 'PENDING' → onboarding approvals awaiting the owner; 'ALL' → every listable state.
    let statuses = ['ACTIVE', 'CONFIRMED'];
    if (status === 'PENDING') statuses = ['PENDING'];
    else if (status === 'ALL') statuses = ['ACTIVE', 'CONFIRMED', 'PENDING', 'COMPLETED'];
    else if (status) statuses = [status];

    let query = supabase
      .from('bookings')
      .select(`
        id,
        user_id,
        pg_id,
        bed_id,
        check_in_date,
        status,
        advance_paid,
        created_at,
        user:users(id, name, email, phone, avatar, gender, kyc_status, aadhaar_number, pan_number),
        bed:beds(id, bed_number, status, price, room_id, room:rooms(id, room_code, room_type, floor)),
        pg:pgs(id, name)
      `)
      .in('pg_id', pgIds)
      .in('status', statuses)
      .order('created_at', { ascending: false })
      .limit(400);

    if (roomId) query = query.eq('bed:beds.room_id', roomId);

    const { data: bookings, error } = await query;

    if (error) {
      console.error('GET /api/tenants error:', error.message);
      return NextResponse.json({ error: 'Failed to fetch tenants' }, { status: 500 });
    }

    const rows = (bookings ?? []) as Record<string, any>[];
    if (rows.length === 0) return NextResponse.json([]);

    const userIds = Array.from(new Set(rows.map((b) => b.user_id).filter(Boolean)));
    const bookingIds = rows.map((b) => b.id);
    const pairPgIds = Array.from(new Set(rows.map((b) => b.pg_id).filter(Boolean)));

    // KYC rows for these users
    const { data: kycRows } = await supabase
      .from('user_kyc_verifications')
      .select('user_id, kyc_status, document_type, id_number')
      .in('user_id', userIds);
    const kycByUser = new Map((kycRows ?? []).map((k: Record<string, unknown>) => [k.user_id as string, k]));

    // Owner notes
    const { data: noteRows } = await supabase
      .from('tenant_notes')
      .select('booking_id, note')
      .in('booking_id', bookingIds);
    const noteByBooking = new Map((noteRows ?? []).map((n: Record<string, unknown>) => [n.booking_id as string, String(n.note || '')]));

    // Rent history (RENT payments) for these users — current + previous 5 months
    const { data: payRows } = await supabase
      .from('payments')
      .select('id, user_id, pg_id, amount, status, paid_date, due_date, created_at, method')
      .eq('type', 'RENT')
      .in('user_id', userIds)
      .in('pg_id', pairPgIds)
      .order('created_at', { ascending: false })
      .limit(1000);

    const rentByUserPg = new Map<string, Record<string, unknown>[]>();
    for (const p of (payRows ?? []) as Record<string, unknown>[]) {
      const key = `${p.user_id}|${p.pg_id}`;
      const list = rentByUserPg.get(key) || [];
      list.push(p);
      rentByUserPg.set(key, list);
    }

    // Per-tenant rent overrides
    const overrides = await opsList('TENANT_RENT_CONFIG', { ownerId: authResult.user.id, limit: 1000 });
    const overrideByBooking = new Map(overrides.map((o) => [o.entity_id, o.details]));

    // Per-tenant follow-up reminders (date + note)
    const followUps = await opsList('TENANT_FOLLOWUP', { ownerId: authResult.user.id, limit: 1000 });
    const followUpByBooking = new Map(followUps.map((o) => [o.entity_id, o.details]));

    // Per-PG default due day
    const dueDayByPg = new Map<string, number>();
    for (const pid of pairPgIds) {
      const s = await getPgOpsSettings(pid);
      dueDayByPg.set(pid, s.rentDueDay);
    }

    const monthPrefixes = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      return d.toISOString().slice(0, 7);
    });

    // Transform bookings into the flat tenant contract
    const tenants = rows.map((b) => {
      const cfg = overrideByBooking.get(b.id) || {};
      const overrideAmount = Number(cfg.rentAmount) > 0 ? Number(cfg.rentAmount) : null;
      const bedPrice = b.bed?.price != null ? Number(b.bed.price) : undefined;
      const history = (rentByUserPg.get(`${b.user_id}|${b.pg_id}`) || [])
        .filter((p) => monthPrefixes.some((m) => String(p.paid_date || p.created_at || '').startsWith(m)))
        .map((p) => ({
          id: String(p.id),
          month: String(p.paid_date || p.created_at || '').slice(0, 7),
          amount: Number(p.amount) || 0,
          status: String(p.status) === 'COMPLETED' ? 'PAID' : String(p.status),
          paidDate: (p.paid_date as string) || undefined,
          method: (p.method as string) || undefined,
        }));

      const currentMonthRecord = history.find((r) => r.month === month) ||
        (rentByUserPg.get(`${b.user_id}|${b.pg_id}`) || [])
          .map((p) => ({ month: String(p.paid_date || p.created_at || '').slice(0, 7), status: String(p.status) === 'COMPLETED' ? 'PAID' : String(p.status) }))
          .find((r) => r.month === month);

      return {
        id: b.user_id,
        booking_id: b.id,
        bookingId: b.id,
        pgId: b.pg_id,
        pgName: b.pg?.name,
        roomId: b.bed?.room_id,
        roomCode: b.bed?.room?.room_code,
        roomType: b.bed?.room?.room_type,
        floor: b.bed?.room?.floor,
        bedId: b.bed_id,
        bedNumber: b.bed?.bed_number,
        rentAmount: overrideAmount ?? bedPrice,
        rentOverridden: overrideAmount != null,
        rentDueDay: Number(cfg.rentDueDay) > 0 ? Number(cfg.rentDueDay) : (dueDayByPg.get(b.pg_id) || 5),
        name: b.user?.name,
        email: b.user?.email,
        phone: b.user?.phone,
        avatar: b.user?.avatar,
        gender: b.user?.gender,
        checkInDate: b.check_in_date,
        joinedAt: b.created_at,
        status: b.status,
        advancePaid: b.advance_paid,
        kycStatus: deriveKycStatus(b.user || {}, kycByUser.get(b.user_id)),
        hasAadhaar: Boolean(b.user?.aadhaar_number) || Boolean(kycByUser.get(b.user_id)?.id_number),
        notes: noteByBooking.get(b.id) || '',
        currentMonthRentStatus: currentMonthRecord ? currentMonthRecord.status : 'NO_RECORD',
        rentRecords: history,
        followUpDate: String(followUpByBooking.get(b.id)?.followUpDate || ''),
        followUpNote: String(followUpByBooking.get(b.id)?.followUpNote || ''),
      };
    });

    return NextResponse.json(tenants);
  } catch (error) {
    console.error('GET /api/tenants error:', error);
    return NextResponse.json({ error: 'Failed to fetch tenants' }, { status: 500 });
  }
}

// POST /api/tenants — Create a tenant (via booking)
export async function POST(request: NextRequest) {
  try {
    // OWNER/ADMIN only — no tenant self-service here
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { userId, pgId, bedId, checkInDate, advancePaid, notes, rentAmount, rentDueDay, aadhaar } = body;

    if (!userId || !pgId || !bedId) {
      return NextResponse.json(
        { error: 'userId, pgId, and bedId are required' },
        { status: 400 }
      );
    }

    // Ownership guard — owner can only check tenants into their own PGs
    const deny = await assertPgOwnership(request, pgId);
    if (deny) return deny;

    // Check bed is available
    const { data: bed, error: bedError } = await supabase
      .from('beds')
      .select('status, room_id')
      .eq('id', bedId)
      .single();

    if (bedError) throw bedError;

    if (!bed || bed.status === 'OCCUPIED') {
      return NextResponse.json(
        { error: 'Bed is already occupied' },
        { status: 400 }
      );
    }

    // Verify room belongs to PG
    const { data: room } = await supabase
      .from('rooms')
      .select('id, pg_id')
      .eq('id', bed.room_id)
      .single();

    if (!room || room.pg_id !== pgId) {
      return NextResponse.json(
        { error: 'Bed does not belong to this PG' },
        { status: 400 }
      );
    }

    // Optional KYC seed: owner-collected Aadhaar number
    if (aadhaar && /^\d{12}$/.test(String(aadhaar).replace(/\s/g, ''))) {
      await supabase.from('users').update({ aadhaar_number: String(aadhaar).replace(/\s/g, '') }).eq('id', userId);
    }

    // Create booking
    const { data: booking, error } = await supabase
      .from('bookings')
      .insert({
        user_id: userId,
        pg_id: pgId,
        bed_id: bedId,
        check_in_date: checkInDate ? new Date(checkInDate).toISOString() : new Date().toISOString(),
        advance_paid: advancePaid || 0,
        status: 'ACTIVE',
      })
      .select('*, user:users(id,name,email,phone), bed:beds(id,bed_number,room_id, room:rooms(id,room_code,room_type,floor)), pg:pgs(id,name)')
      .single();

    if (error) throw error;

    // Mark bed as occupied
    await supabase.from('beds').update({ status: 'OCCUPIED' }).eq('id', bedId);

    // Persist owner-provided rent config + notes
    const bookingId = (booking as { id: string }).id;
    if (Number(rentAmount) > 0 || Number(rentDueDay) > 0) {
      await upsertRentConfig(authResult.user.id, bookingId, {
        ...(Number(rentAmount) > 0 ? { rentAmount: Number(rentAmount) } : {}),
        ...(Number(rentDueDay) > 0 ? { rentDueDay: Number(rentDueDay) } : {}),
      });
    }
    if (notes && String(notes).trim()) {
      await upsertTenantNote(authResult.user.id, { id: bookingId, user_id: userId, pg_id: pgId }, String(notes).trim());
    }

    // First month's rent shows as PENDING on the Rent page immediately
    await createMonthlyRentIfMissing(userId, pgId, bookingId);

    // Welcome the tenant into their new stay
    try {
      const pgName = ((booking as { pg?: { name?: string } })?.pg?.name) || 'your PG';
      await notifyUser(userId, `Welcome to ${pgName}`, `Your onboarding at ${pgName} is confirmed. Reach out to the PG owner any time from My Stay.`, 'SUCCESS', { kind: 'onboarding-approved', pgId, bookingId });
    } catch { /* non-fatal */ }

    // Log activity
    try {
      await supabase.from('activity_log').insert({
        owner_id: authResult.user.id,
        action: 'TENANT_ADDED',
        details: `Added tenant to bed #${(bed as Record<string, unknown>)?.bed_number || bedId}`,
      });
    } catch { /* ignore log failures */ }

    return NextResponse.json(booking, { status: 201 });
  } catch (error) {
    console.error('POST /api/tenants error:', error);
    return NextResponse.json({ error: 'Failed to create tenant' }, { status: 500 });
  }
}

// PUT /api/tenants — Update tenant (approve/reject, change bed/status, notes, rent config)
export async function PUT(request: NextRequest) {
  try {
    // OWNER/ADMIN only
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { bookingId, status, newBedId, notes, rentAmount, rentDueDay, followUpDate, followUpNote } = body;

    if (!bookingId) {
      return NextResponse.json({ error: 'bookingId is required' }, { status: 400 });
    }

    // Fetch existing booking (with pg → owner chain)
    const { data: existing, error: fetchError } = await supabase
      .from('bookings')
      .select('id, user_id, bed_id, status, pg_id, pg:pgs(id, name, owner_id)')
      .eq('id', bookingId)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Ownership guard through booking → pg → owner_id
    const bookingPgId = (existing as unknown as { pg_id?: string; pg?: { id?: string } }).pg_id ||
      (existing as unknown as { pg?: { id?: string } }).pg?.id;
    if (bookingPgId) {
      const deny = await assertPgOwnership(request, bookingPgId);
      if (deny) return deny;
    }

    // Handle bed change
    if (newBedId && newBedId !== existing.bed_id) {
      const { data: newBed } = await supabase
        .from('beds')
        .select('id, status')
        .eq('id', newBedId)
        .single();

      if (!newBed || newBed.status === 'OCCUPIED') {
        return NextResponse.json({ error: 'Target bed is not available' }, { status: 409 });
      }

      // Release old bed, occupy new
      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', existing.bed_id);
      await supabase.from('beds').update({ status: 'OCCUPIED' }).eq('id', newBedId);
    }

    // Handle status change
    if (status === 'CANCELLED' || status === 'COMPLETED') {
      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', existing.bed_id);
    }

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (newBedId) updateData.bed_id = newBedId;

    let booking = existing as Record<string, unknown>;
    if (Object.keys(updateData).length > 0) {
      const { data, error } = await supabase
        .from('bookings')
        .update(updateData)
        .eq('id', bookingId)
        .select()
        .single();
      if (error) throw error;
      booking = (data as Record<string, unknown>) || booking;
    }

    // Notes (tenant_notes table)
    if (notes !== undefined) {
      await upsertTenantNote(authResult.user.id, {
        id: bookingId,
        user_id: (existing as { user_id: string }).user_id,
        pg_id: bookingPgId || '',
      }, String(notes || ''));
    }

    // Rent config override
    if (Number(rentAmount) > 0 || Number(rentDueDay) > 0) {
      await upsertRentConfig(authResult.user.id, bookingId, {
        ...(Number(rentAmount) > 0 ? { rentAmount: Number(rentAmount) } : {}),
        ...(Number(rentDueDay) > 0 ? { rentDueDay: Number(rentDueDay) } : {}),
      });
    }

    // Follow-up reminder
    if (followUpDate !== undefined || followUpNote !== undefined) {
      await upsertFollowUp(
        authResult.user.id,
        bookingId,
        String(followUpDate || ''),
        String(followUpNote || '')
      );
    }

    // Notify the tenant on approval / rejection of their onboarding request
    if (status === 'ACTIVE' && (existing as { status?: string }).status === 'PENDING') {
      try {
        const pgName = ((existing as unknown as { pg?: { name?: string } }).pg?.name) || 'the PG';
        await notifyUser((existing as { user_id: string }).user_id, `Stay approved — ${pgName}`, `Good news! The PG owner approved your onboarding at ${pgName}. You can now use all tenant features for this stay.`, 'SUCCESS', { kind: 'onboarding-approved', pgId: bookingPgId, bookingId });
      } catch { /* non-fatal */ }
      if (bookingPgId) {
        await createMonthlyRentIfMissing((existing as { user_id: string }).user_id, bookingPgId, bookingId);
      }
    } else if (status === 'CANCELLED' && (existing as { status?: string }).status === 'PENDING') {
      try {
        const pgName = ((existing as unknown as { pg?: { name?: string } }).pg?.name) || 'the PG';
        await notifyUser((existing as { user_id: string }).user_id, `Onboarding declined — ${pgName}`, `Your onboarding request at ${pgName} was declined by the PG owner. Explore other PGs on StayEg.`, 'WARNING', { kind: 'onboarding-rejected', pgId: bookingPgId, bookingId });
      } catch { /* non-fatal */ }
    }

    return NextResponse.json(booking);
  } catch (error) {
    console.error('PUT /api/tenants error:', error);
    return NextResponse.json({ error: 'Failed to update tenant' }, { status: 500 });
  }
}

// DELETE /api/tenants — Remove tenant (cancel booking, free bed)
export async function DELETE(request: NextRequest) {
  try {
    // OWNER/ADMIN only
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const bookingId = searchParams.get('bookingId');

    if (!bookingId) {
      return NextResponse.json({ error: 'bookingId is required' }, { status: 400 });
    }

    // Fetch booking to get bed_id (+ pg ownership chain)
    const { data: booking, error: fetchError } = await supabase
      .from('bookings')
      .select('bed_id, user_id, pg:pgs(id, name)')
      .eq('id', bookingId)
      .single();

    if (fetchError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Ownership guard
    const bookingPgId = (booking as unknown as { pg?: { id?: string } })?.pg?.id;
    if (bookingPgId) {
      const deny = await assertPgOwnership(request, bookingPgId);
      if (deny) return deny;
    }

    // Cancel booking
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'CANCELLED' })
      .eq('id', bookingId);

    if (error) throw error;

    // Free the bed
    if ((booking as { bed_id?: string }).bed_id) {
      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', (booking as { bed_id?: string }).bed_id!);
    }

    // Let the tenant know
    try {
      const pgName = ((booking as unknown as { pg?: { name?: string } }).pg?.name) || 'the PG';
      await notifyUser((booking as { user_id?: string }).user_id || '', `Stay ended — ${pgName}`, `Your stay at ${pgName} has been ended by the PG owner. Questions? Contact support from the app.`, 'INFO', { kind: 'onboarding-removed', pgId: bookingPgId, bookingId });
    } catch { /* non-fatal */ }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/tenants error:', error);
    return NextResponse.json({ error: 'Failed to delete tenant' }, { status: 500 });
  }
}
