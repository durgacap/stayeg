import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';

// ============================
// GET /api/tenants/[id] — fetch single tenant booking details
// ============================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { id } = await params;

    const { data: booking, error } = await supabase
      .from('bookings')
      .select(`
        *,
        user:users(id, name, email, phone, avatar, gender, city),
        bed:beds(id, bed_number, status, price, room_id, room:rooms(id, room_code, room_type, floor, has_ac, has_attached_bath)),
        pg:pgs(id, name, address, city),
        payments:payments(id, amount, type, status, created_at, paid_date)
      `)
      .eq('id', id)
      .single();

    // SECURITY FIX (v2.1): ownership guard — the booking's PG must belong to
    // the caller (ADMIN bypasses). Previously role-check only.
    if (booking?.pg_id) {
      const deny = await assertPgOwnership(request, booking.pg_id);
      if (deny) return deny;
    }

    if (error || !booking) {
      return NextResponse.json({ error: 'Tenant booking not found' }, { status: 404 });
    }

    return NextResponse.json(booking);
  } catch (error) {
    console.error('Error fetching tenant:', error);
    return NextResponse.json({ error: 'Failed to fetch tenant' }, { status: 500 });
  }
}

// ============================
// PUT /api/tenants/[id] — update a single tenant booking
// ============================

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const { status, newBedId } = body;

    // Fetch existing booking
    const { data: existing, error: fetchError } = await supabase
      .from('bookings')
      .select('id, bed_id, status, pg_id')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // SECURITY FIX (v2.1): ownership guard (booking → pg → owner)
    const deny = await assertPgOwnership(request, existing.pg_id);
    if (deny) return deny;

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

      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', existing.bed_id);
      await supabase.from('beds').update({ status: 'OCCUPIED' }).eq('id', newBedId);
    }

    // Handle status change
    if (status === 'CANCELLED' || status === 'COMPLETED') {
      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', existing.bed_id);
    } else if (status === 'ACTIVE' && (existing.status === 'CANCELLED' || existing.status === 'COMPLETED')) {
      await supabase.from('beds').update({ status: 'OCCUPIED' }).eq('id', existing.bed_id);
    }

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (newBedId) updateData.bed_id = newBedId;

    const { data: booking, error } = await supabase
      .from('bookings')
      .update(updateData)
      .eq('id', id)
      .select(`
        *,
        user:users(id, name, email, phone),
        bed:beds(id, bed_number, status, room:rooms(id, room_code, room_type, floor)),
        pg:pgs(id, name, address)
      `)
      .single();

    if (error) throw error;

    return NextResponse.json(booking);
  } catch (error) {
    console.error('Error updating tenant:', error);
    return NextResponse.json({ error: 'Failed to update tenant' }, { status: 500 });
  }
}

// ============================
// DELETE /api/tenants/[id] — delete a tenant booking
// ============================

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { id } = await params;

    // Fetch booking
    const { data: booking, error: fetchError } = await supabase
      .from('bookings')
      .select('id, bed_id, status, pg_id')
      .eq('id', id)
      .single();

    // SECURITY FIX (v2.1): ownership guard (booking → pg → owner)
    const denyDel = await assertPgOwnership(request, booking?.pg_id);
    if (denyDel) return denyDel;

    if (fetchError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Cancel the booking
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'CANCELLED' })
      .eq('id', id);

    if (error) throw error;

    // Free the bed if it was active
    if (booking.status === 'ACTIVE' || booking.status === 'CONFIRMED') {
      await supabase.from('beds').update({ status: 'AVAILABLE' }).eq('id', booking.bed_id);
    }

    return NextResponse.json({ success: true, message: 'Tenant has been removed' });
  } catch (error) {
    console.error('Error deleting tenant:', error);
    return NextResponse.json({ error: 'Failed to delete tenant' }, { status: 500 });
  }
}
