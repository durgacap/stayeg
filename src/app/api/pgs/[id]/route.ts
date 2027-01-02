import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';
import { getDemoPGById } from '@/lib/demo-data';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!isSupabaseReady()) {
      const demo = getDemoPGById(id);
      if (!demo) return NextResponse.json({ error: 'PG not found' }, { status: 404 });
      return NextResponse.json({ ...demo, images: demo.imagesList, amenities: demo.amenitiesList });
    }

    const { data: pg, error } = await supabase
      .from('pgs')
      .select('*, owner:users(id,name,phone,avatar,email), rooms(*, beds(*))')
      .eq('id', id)
      .single();

    if (error) {
      if (isSupabaseNetworkError(error)) {
        const demo = getDemoPGById(id);
        if (!demo) return NextResponse.json({ error: 'PG not found' }, { status: 404 });
        return NextResponse.json({ ...demo, images: demo.imagesList, amenities: demo.amenitiesList });
      }
      if (error.code === 'PGRST116') {
        return NextResponse.json({ error: 'PG not found' }, { status: 404 });
      }
      console.error('Error fetching PG:', error.message);
      return NextResponse.json({ error: 'Failed to fetch PG' }, { status: 500 });
    }

    if (!pg) {
      return NextResponse.json({ error: 'PG not found' }, { status: 404 });
    }

    // ── SECURITY: public visibility gate ────────────────────────────────
    // PENDING/REJECTED PGs must not be exposed to anonymous callers. Detect
    // the requester via the Authorization header (same requireSession pattern
    // as /api/bookings) — a failed/absent session simply means "not privileged".
    const authResult = await requireSession(request);
    const viewer = 'user' in authResult ? authResult.user : null;

    const isOwner = !!viewer && viewer.role === 'OWNER' && viewer.id === pg.owner_id;
    const isAdmin = !!viewer && viewer.role === 'ADMIN';
    const isPrivileged = isOwner || isAdmin;

    // Match GET /api/pgs: tenants can view owner-published non-rejected PGs
    // (or StayEg-approved/verified PGs). Moderation-rejected or unpublished drafts stay private.
    const isPubliclyVisible =
      (pg.is_published === true && pg.status !== 'REJECTED') ||
      pg.status === 'APPROVED' ||
      pg.is_verified === true;
    if (!isPubliclyVisible && !isPrivileged) {
      // Do not reveal the existence of non-public PGs to the public.
      return NextResponse.json({ error: 'PG not found' }, { status: 404 });
    }

    // Sort rooms by floor then room_code, and beds by bed_number
    const sortedRooms = (pg.rooms || [])
      .sort((a: any, b: any) => {
        if (a.floor !== b.floor) return a.floor - b.floor;
        return (a.room_code || '').localeCompare(b.room_code || '');
      })
      .map((room: any) => ({
        ...room,
        beds: (room.beds || []).sort((a: any, b: any) => a.bed_number - b.bed_number),
      }));

    const formatted = {
      ...pg,
      images: pg.images ? pg.images.split(',').filter(Boolean) : [],
      amenities: pg.amenities ? pg.amenities.split(',').filter(Boolean) : [],
      rooms: sortedRooms.map((room: any) => ({
        ...room,
        beds: room.beds.map((bed: any) => ({
          ...bed,
          price: bed.price ?? pg.price,
        })),
      })),
    };

    // ── SECURITY: strip owner contact PII from public responses ─────────
    // Owner email/phone are only returned to the PG's owner or an admin.
    if (!isPrivileged && formatted.owner) {
      const { email: _ownerEmail, phone: _ownerPhone, ...ownerWithoutContact } = formatted.owner as Record<string, unknown>;
      formatted.owner = ownerWithoutContact;
    }

    return NextResponse.json(formatted);
  } catch (error) {
    console.error('Error fetching PG:', error);
    return NextResponse.json({ error: 'Failed to fetch PG' }, { status: 500 });
  }
}
