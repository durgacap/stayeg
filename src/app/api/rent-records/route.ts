import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { rentMonthOf, ensureMonthRentRecord } from '@/lib/rent';
import { notifyUser } from '@/lib/user-notifications';

// GET /api/rent-records?tenantId=...&pgId=...&ownerId=...&month=...&status=...
// Enriched contract: month (derived from due/paid/created), tenant {id,name,phone},
// pg {id,name}, room {roomCode}, bed {bedNumber} — everything the Rent UI renders.
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    let tenantId = searchParams.get('tenantId');
    const pgId = searchParams.get('pgId');
    const ownerId = searchParams.get('ownerId');
    const month = /^\d{4}-\d{2}$/.test(String(searchParams.get('month'))) ? String(searchParams.get('month')) : null;
    const status = searchParams.get('status');

    // TENANT can only view their own rent records
    if (authResult.user.role === 'TENANT') {
      tenantId = authResult.user.id;
    }

    // OWNER can only view records in their own PGs
    if (authResult.user.role === 'OWNER' && ownerId && ownerId !== authResult.user.id) {
      return NextResponse.json({ error: 'Forbidden: can only view rent records for your own PGs' }, { status: 403 });
    }

    if (!tenantId && !pgId && !ownerId) {
      return NextResponse.json({ error: 'tenantId, pgId, or ownerId required' }, { status: 400 });
    }

    // Resolve PG scope
    let pgIds: string[] | null = null;
    if (pgId) {
      pgIds = [pgId];
    } else if (ownerId && !tenantId) {
      const { data: pgs } = await supabase.from('pgs').select('id').eq('owner_id', ownerId);
      pgIds = (pgs ?? []).map((p: { id: string }) => p.id);
      if (!pgIds || pgIds.length === 0) return NextResponse.json([]);
    }

    // Rent records are tracked via the payments table (type='RENT')
    let query = supabase
      .from('payments')
      .select('*, user:users(id,name,phone), pg:pgs(id,name)')
      .eq('type', 'RENT')
      .order('created_at', { ascending: false })
      .limit(500);

    if (tenantId) query = query.eq('user_id', tenantId);
    if (pgIds && pgIds.length > 0) query = query.in('pg_id', pgIds);
    if (status) query = query.eq('status', status);

    const { data: records, error } = await query;
    if (error) {
      console.error('GET /api/rent-records error:', error.message);
      return NextResponse.json({ error: 'Failed to fetch rent records' }, { status: 500 });
    }

    let rows = (records ?? []) as Record<string, any>[];

    // Month is derived (due_date → paid_date → created_at); filter in JS
    if (month) rows = rows.filter((r) => rentMonthOf(r) === month);

    // Enrich with room/bed via the tenant's booking in that PG
    const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
    const rowPgIds = Array.from(new Set(rows.map((r) => r.pg_id).filter(Boolean)));
    const bookingByKey = new Map<string, Record<string, unknown>>();
    if (userIds.length > 0 && rowPgIds.length > 0) {
      const { data: bookings } = await supabase
        .from('bookings')
        .select(`
          id, user_id, pg_id, bed_id,
          bed:beds(id, bed_number, room_id, room:rooms(id, room_code))
        `)
        .in('user_id', userIds)
        .in('pg_id', rowPgIds)
        .in('status', ['ACTIVE', 'CONFIRMED'])
        .order('created_at', { ascending: false });
      for (const b of (bookings ?? []) as Record<string, any>[]) {
        const key = `${b.user_id}|${b.pg_id}`;
        if (!bookingByKey.has(key)) bookingByKey.set(key, b); // most recent booking wins
      }
    }

    const enriched = rows.map((r) => {
      const b = bookingByKey.get(`${r.user_id}|${r.pg_id}`);
      const bed = (b?.bed as Record<string, unknown> | null) || null;
      const room = (bed?.room as Record<string, unknown> | null) || null;
      const user = (r.user as Record<string, unknown> | null) || {};
      const pg = (r.pg as Record<string, unknown> | null) || {};
      const normalizedStatus = r.status === 'COMPLETED' ? 'PAID' : r.status;
      return {
        id: r.id,
        userId: r.user_id,
        pgId: r.pg_id,
        amount: Number(r.amount) || 0,
        status: normalizedStatus,
        method: r.method,
        notes: r.notes,
        month: rentMonthOf(r),
        dueDate: r.due_date,
        paidDate: r.paid_date,
        createdAt: r.created_at,
        tenant: {
          id: r.user_id,
          name: user.name || 'Unknown',
          phone: user.phone || '',
          pg: { id: pg.id || r.pg_id, name: pg.name || '' },
          room: room ? { roomCode: room.room_code } : null,
          bed: bed ? { bedNumber: bed.bed_number } : null,
        },
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('GET /api/rent-records error:', error);
    return NextResponse.json({ error: 'Failed to fetch rent records' }, { status: 500 });
  }
}

// POST /api/rent-records — Create a rent payment record
//   { userId, pgId, amount, month?, dueDay?, status?, method?, notes? }  — single record
//   { generateMonth: 'YYYY-MM', pgId? }                                  — Rent Run: one PENDING
//     record for EVERY active tenant of the owner's PGs (idempotent per tenant).
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { userId, pgId, month, amount, status, method, notes, dueDay } = body;

    // ── Rent Run: generate the month for every active tenant at once ──
    if (body?.generateMonth && authResult.user.role !== 'TENANT') {
      const genMonth = /^\d{4}-\d{2}$/.test(String(body.generateMonth))
        ? String(body.generateMonth)
        : new Date().toISOString().slice(0, 7);

      // Owner's PGs (optionally narrowed to one)
      let pgScope: string[] = [];
      if (pgId) {
        const { data: pg } = await supabase.from('pgs').select('owner_id').eq('id', pgId).single();
        if (!pg || (pg as { owner_id?: string }).owner_id !== authResult.user.id) {
          return NextResponse.json({ error: 'Forbidden: PG does not belong to you' }, { status: 403 });
        }
        pgScope = [pgId];
      } else {
        const { data: pgs } = await supabase.from('pgs').select('id').eq('owner_id', authResult.user.id);
        pgScope = (pgs ?? []).map((p: { id: string }) => p.id);
      }
      if (pgScope.length === 0) return NextResponse.json({ created: 0, skipped: 0, missingRent: 0 });

      // Active bookings across those PGs
      const { data: bookings } = await supabase
        .from('bookings')
        .select('id, user_id, pg_id, bed_id, bed:beds(price), pg:pgs(name)')
        .in('pg_id', pgScope)
        .in('status', ['ACTIVE', 'CONFIRMED']);

      let created = 0;
      let skipped = 0;
      let missingRent = 0;
      const monthLabel = new Date(genMonth + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      for (const b of (bookings ?? []) as Record<string, any>[]) {
        const bedPrice = Number((b.bed as { price?: number } | null)?.price) || 0;
        if (bedPrice <= 0) { missingRent++; continue; }
        const id = await ensureMonthRentRecord({
          userId: String(b.user_id),
          pgId: String(b.pg_id),
          amount: bedPrice,
          month: genMonth,
        });
        if (id) {
          created++;
          try {
            const pgName = (b.pg as { name?: string } | null)?.name || 'your PG';
            await notifyUser(
              String(b.user_id),
              `Rent due for ${monthLabel}`,
              `Your rent of ₹${bedPrice} for ${monthLabel} at ${pgName} is due. Pay directly to the PG owner — the owner confirms it in the app.`,
              'INFO',
              { kind: 'rent-due', pgId: b.pg_id, month: genMonth, amount: bedPrice }
            );
          } catch { /* notifications never block the run */ }
        } else {
          skipped++;
        }
      }
      return NextResponse.json({ created, skipped, missingRent, month: genMonth }, { status: 201 });
    }

    // TENANT can only create rent records for themselves
    const recordUserId = authResult.user.role === 'TENANT' ? authResult.user.id : userId;
    // Only OWNER can create with status PAID/COMPLETED
    // NOTE: the payments table's status check constraint only accepts
    // COMPLETED (never 'PAID') — normalize before insert.
    const rawStatus = (authResult.user.role === 'TENANT') ? 'PENDING' : (status || 'PENDING');
    const recordStatus = rawStatus === 'PAID' ? 'COMPLETED' : rawStatus;

    if (!recordUserId || !pgId || !amount) {
      return NextResponse.json({ error: 'userId, pgId, and amount required' }, { status: 400 });
    }

    // Ownership guard for owners creating records in their PGs
    if (authResult.user.role === 'OWNER') {
      const { data: pg } = await supabase.from('pgs').select('owner_id').eq('id', pgId).single();
      if (!pg || (pg as { owner_id?: string }).owner_id !== authResult.user.id) {
        return NextResponse.json({ error: 'Forbidden: PG does not belong to you' }, { status: 403 });
      }
    }

    // due_date carries the month: <month>-<dueDay>
    let dueDateIso: string | null = null;
    const targetMonth = /^\d{4}-\d{2}$/.test(String(month)) ? String(month) : new Date().toISOString().slice(0, 7);
    const day = Number(dueDay) > 0 && Number(dueDay) <= 28 ? Number(dueDay) : 5;
    const [year, mon] = targetMonth.split('-').map(Number);
    dueDateIso = new Date(Date.UTC(year, mon - 1, day)).toISOString();

    const { data: record, error } = await supabase
      .from('payments')
      .insert({
        user_id: recordUserId,
        pg_id: pgId,
        amount: Math.max(0, Number(amount) || 0),
        type: 'RENT',
        status: recordStatus,
        method: method || null,
        notes: notes || null,
        due_date: dueDateIso,
        paid_date: recordStatus === 'PAID' || recordStatus === 'COMPLETED' ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (error) {
      console.error('POST /api/rent-records error:', error.message);
      return NextResponse.json({ error: 'Failed to create rent record' }, { status: 500 });
    }

    // Tenant knows a rent entry was created for them
    try {
      const monthLabel = new Date(targetMonth + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      await notifyUser(
        String(recordUserId),
        `Rent due for ${monthLabel}`,
        `Your rent of ₹${Math.max(0, Number(amount) || 0)} for ${monthLabel} is due on day ${day}.`,
        'INFO',
        { kind: 'rent-due', pgId, month: targetMonth, amount: Number(amount) || 0 }
      );
    } catch { /* non-fatal */ }

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    console.error('POST /api/rent-records error:', error);
    return NextResponse.json({ error: 'Failed to create rent record' }, { status: 500 });
  }
}

// PUT /api/rent-records — Update rent record (mark as paid)
export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, status, method, notes } = body;

    if (!id) {
      return NextResponse.json({ error: 'Record id required' }, { status: 400 });
    }

    // Ownership check: TENANT can only update their own records
    if (authResult.user.role === 'TENANT') {
      const { data: existingRecord } = await supabase
        .from('payments')
        .select('user_id')
        .eq('id', id)
        .single();
      if (!existingRecord || existingRecord.user_id !== authResult.user.id) {
        return NextResponse.json({ error: 'Record not found' }, { status: 404 });
      }
      // Tenants can only add method/notes, not change status
      const tenantUpdateData: Record<string, unknown> = {};
      if (method) tenantUpdateData.method = method;
      if (notes !== undefined) tenantUpdateData.notes = notes || null;

      const { data: record, error } = await supabase
        .from('payments')
        .update(tenantUpdateData)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('PUT /api/rent-records error:', error.message);
        return NextResponse.json({ error: 'Failed to update rent record' }, { status: 500 });
      }

      return NextResponse.json(record);
    }

    // Owners must own the PG the record belongs to
    if (authResult.user.role === 'OWNER') {
      const { data: existing } = await supabase
        .from('payments')
        .select('pg_id, pg:pgs(owner_id)')
        .eq('id', id)
        .single();
      const recPgOwner = ((existing as unknown as { pg?: { owner_id?: string } } | null)?.pg?.owner_id) ||
        ((existing as unknown as { pg_id?: string } | null)?.pg_id ?? null);
      let ownerOk = recPgOwner === authResult.user.id;
      if (!ownerOk && recPgOwner) {
        const { data: pg } = await supabase.from('pgs').select('owner_id').eq('id', recPgOwner).single();
        ownerOk = Boolean(pg && (pg as { owner_id?: string }).owner_id === authResult.user.id);
      }
      if (!ownerOk) return NextResponse.json({ error: 'Forbidden: record is not in your PG' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = {};
    // Normalize 'PAID' → 'COMPLETED' — the payments status check constraint
    // rejects 'PAID', and the UI has historically sent PAID here.
    const normalizedStatus = status === 'PAID' ? 'COMPLETED' : status;
    if (normalizedStatus) updateData.status = normalizedStatus;
    if (method) updateData.method = method;
    if (notes !== undefined) updateData.notes = notes || null;
    if ((normalizedStatus === 'PAID' || normalizedStatus === 'COMPLETED')) {
      updateData.paid_date = new Date().toISOString();
    }

    const { data: record, error } = await supabase
      .from('payments')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('PUT /api/rent-records error:', error.message);
      return NextResponse.json({ error: 'Failed to update rent record' }, { status: 500 });
    }

    // Tenant is told their payment was recorded — no silent confirmations
    const rec = record as Record<string, unknown> | null;
    if (rec && (normalizedStatus === 'PAID' || normalizedStatus === 'COMPLETED')) {
      try {
        const monthLabel = rentMonthOf(rec)
          ? new Date(rentMonthOf(rec) + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
          : 'this month';
        await notifyUser(
          String(rec.user_id || ''),
          `Rent received — ₹${Number(rec.amount) || 0}`,
          `Your ${monthLabel} rent of ₹${Number(rec.amount) || 0} was recorded as paid (${String(method || 'cash')}). Thank you!`,
          'SUCCESS',
          { kind: 'rent-paid', paymentId: String(rec.id || id), pgId: rec.pg_id }
        );
      } catch { /* non-fatal */ }
    }

    return NextResponse.json(record);
  } catch (error) {
    console.error('PUT /api/rent-records error:', error);
    return NextResponse.json({ error: 'Failed to update rent record' }, { status: 500 });
  }
}
