import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';
import { getDemoPGs } from '@/lib/demo-data';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole } from '@/lib/api-auth';

function sortDemoPGs<T extends { price?: number; rating?: number; created_at?: string }>(rows: T[], sortBy: string): T[] {
  const copy = [...rows];
  if (sortBy === 'price_asc') copy.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  else if (sortBy === 'price_desc') copy.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
  else if (sortBy === 'newest') copy.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  else copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  return copy;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // Admin scope: the moderation queue needs EVERY PG — PENDING drafts and
    // unpublished listings included. Without this, GET /api/pgs applied the
    // public-tenant filters (is_published + AVAILABLE bed) and silently hid
    // exactly the rows awaiting approval from the Admin PG Verification table.
    const isAdminScope = searchParams.get('scope') === 'admin';
    if (isAdminScope) {
      const auth = await requireSessionWithRole(request, ['ADMIN']);
      if ('error' in auth) return auth.error;
    }

    const ownerId = searchParams.get('ownerId') || '';
    const gender = searchParams.get('gender') || '';
    const queryStr = searchParams.get('query') || '';
    const minPrice = parseFloat(searchParams.get('minPrice') || '0');
    const maxPrice = parseFloat(searchParams.get('maxPrice') || '999999');
    const sortBy = searchParams.get('sortBy') || (isAdminScope ? 'newest' : 'rating');
    const city = searchParams.get('city') || 'Bangalore';
    const amenities = searchParams.get('amenities')?.split(',').filter(Boolean) || [];

    if (!isSupabaseReady()) {
      const demo = sortDemoPGs(
        getDemoPGs({ ownerId: ownerId || undefined, gender, query: queryStr, minPrice, maxPrice, city, amenities }),
        sortBy
      );
      return NextResponse.json(isAdminScope ? [] : demo, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    // Public tenant listings use INNER joins so that only PGs having at least
    // one AVAILABLE bed are returned (auto-hide when all beds are full);
    // the owner view keeps LEFT joins so draft/empty PGs stay visible.
    const isPublicListing = !ownerId && !isAdminScope;
    let query = supabase
      .from('pgs')
      .select(
        isPublicListing
          ? '*, owner:users(id,name,phone,avatar), rooms!inner(*, beds!inner(*))'
          : '*, owner:users(id,name,phone,avatar), rooms(*, beds(*))'
      );

    // Owner view: show all their PGs regardless of status.
    // Security: requires a session; non-ADMIN users may only list their OWN PGs
    // (prevents leaking PENDING/REJECTED listings of arbitrary owners).
    if (ownerId) {
      const auth = await requireSession(request);
      if ('error' in auth) return auth.error;
      if (auth.user.role !== 'ADMIN' && ownerId !== auth.user.id) {
        return NextResponse.json({ error: 'Forbidden: you can only view your own PGs' }, { status: 403 });
      }
      query = query.eq('owner_id', ownerId);
    } else if (isAdminScope) {
      // Admin moderation view: every PG in every state (PENDING drafts,
      // unpublished, approved, rejected) — no visibility filters.
    } else {
      // Public tenant view: live listings = owner-published with at least one
      // bookable bed (AVAILABLE/RESERVED) and not rejected by moderation.
      // Owners control publish/unpublish themselves (free booking platform);
      // StayEg verification remains a separate badge (is_verified/status).
      query = query
        .neq('status', 'REJECTED')
        .eq('is_published', true)
        .eq('rooms.beds.status', 'AVAILABLE');
      query = query.eq('city', city);
    }

    if (gender && gender !== 'ALL') {
      query = query.eq('gender', gender);
    }

    if (queryStr) {
      const sanitizedQuery = queryStr.replace(/[%_\\]/g, '\\$&');
      query = query.or(`name.ilike.%${sanitizedQuery}%,address.ilike.%${sanitizedQuery}%`);
    }

    if (minPrice > 0) {
      query = query.gte('price', minPrice);
    }
    if (maxPrice < 999999) {
      query = query.lte('price', maxPrice);
    }

    // Amenities filter: chain .like for each amenity
    for (const a of amenities) {
      query = query.like('amenities', `%${a}%`);
    }

    // Sorting
    if (sortBy === 'price_asc') query = query.order('price', { ascending: true });
    else if (sortBy === 'price_desc') query = query.order('price', { ascending: false });
    else if (sortBy === 'rating') query = query.order('rating', { ascending: false });
    else if (sortBy === 'newest') query = query.order('created_at', { ascending: false });

    query = query.limit(isAdminScope ? 200 : 50);

    const { data: pgs, error } = await query;
    if (error) {
      if (isSupabaseNetworkError(error)) {
        const demo = sortDemoPGs(
          getDemoPGs({ ownerId: ownerId || undefined, gender, query: queryStr, minPrice, maxPrice, city, amenities }),
          sortBy
        );
        return NextResponse.json(isAdminScope ? [] : demo, {
          headers: { 'Cache-Control': 'no-store' },
        });
      }
      console.error('Error fetching PGs:', error.message);
      return NextResponse.json({ error: 'Failed to fetch PGs' }, { status: 500 });
    }

    const formatted = (pgs || []).map((pg: Record<string, unknown>) => ({
      ...pg,
      images: typeof pg.images === 'string' ? pg.images.split(',').filter(Boolean) : [],
      amenities: typeof pg.amenities === 'string' ? pg.amenities.split(',').filter(Boolean) : [],
      rooms: Array.isArray(pg.rooms) ? (pg.rooms as Record<string, unknown>[]).map((room) => ({
        ...room,
        beds: Array.isArray(room.beds) ? (room.beds as Record<string, unknown>[]).map((bed) => ({
          ...bed,
          price: bed.price ?? (pg as Record<string, unknown>).price,
        })) : [],
      })) : [],
    }));

    return NextResponse.json(formatted, {
      // Admin and owner-private scopes must NEVER be cached — toggling publish
      // or editing rooms/photos would otherwise show stale data for 60–300s.
      headers: {
        'Cache-Control': isAdminScope || ownerId
          ? 'no-store'
          : 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    if (isSupabaseNetworkError(error)) {
      return NextResponse.json(getDemoPGs(), { headers: { 'Cache-Control': 'no-store' } });
    }
    console.error('Error fetching PGs:', error);
    return NextResponse.json({ error: 'Failed to fetch PGs' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSupabaseReady()) {
      return NextResponse.json({ error: 'Database not configured. Add real Supabase credentials to enable changes.' }, { status: 503 });
    }
    // Auth guard: only OWNER and ADMIN can create PGs
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { name, ownerId, description, address, city, gender, price, securityDeposit, amenities, images } = body;
    if (!name || !address) {
      return NextResponse.json({ error: 'name and address are required' }, { status: 400 });
    }

    // SECURITY FIX (v2.1): owner_id is derived from the session, never from
    // the client body — an OWNER could previously create a PG attributed to
    // someone else. ADMINs may pass ownerId explicitly.
    const effectiveOwnerId =
      authResult.user.role === 'ADMIN' && ownerId ? ownerId : authResult.user.id;

    const { data: pg, error } = await supabase
      .from('pgs')
      .insert({
        name,
        owner_id: effectiveOwnerId,
        description,
        address,
        city: city || 'Bangalore',
        gender: gender || 'UNISEX',
        price: price || 0,
        security_deposit: securityDeposit || 0,
        amenities: Array.isArray(amenities) ? amenities.filter(Boolean).join(',') : typeof amenities === 'string' ? amenities : '',
        images: Array.isArray(images) ? images.filter(Boolean).join(',') : typeof images === 'string' ? images : '',
        status: 'PENDING',
        is_published: false,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(pg, { status: 201 });
  } catch (error) {
    console.error('Error creating PG:', error);
    return NextResponse.json({ error: 'Failed to create PG' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    if (!isSupabaseReady()) {
      return NextResponse.json({ error: 'Database not configured. Add real Supabase credentials to enable changes.' }, { status: 503 });
    }
    // Auth guard: only OWNER and ADMIN can update PGs
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, ...data } = body;
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    // SECURITY FIX (v2.1): ownership enforcement + privilege-escalation guard.
    // Previously ANY owner could edit ANY PG and self-approve it
    // (status:'APPROVED' / is_verified:true).
    const { data: pgRow } = await supabase
      .from('pgs')
      .select('id,owner_id')
      .eq('id', id)
      .limit(1);
    if (!pgRow?.[0]) {
      return NextResponse.json({ error: 'PG not found' }, { status: 404 });
    }
    const isAdminUser = authResult.user.role === 'ADMIN';
    if (!isAdminUser && pgRow[0].owner_id !== authResult.user.id) {
      return NextResponse.json({ error: 'Forbidden: you can only edit your own PGs' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.city !== undefined) updateData.city = data.city;
    if (data.gender !== undefined) updateData.gender = data.gender;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.securityDeposit !== undefined) updateData.security_deposit = data.securityDeposit;
    if (data.amenities !== undefined) updateData.amenities = Array.isArray(data.amenities) ? data.amenities.join(',') : data.amenities;
    if (data.images !== undefined) updateData.images = Array.isArray(data.images) ? data.images.join(',') : data.images;
    // Publish/unpublish is the owner's own control (free booking platform):
    // the API still guards that the PG has a bookable bed before publishing.
    if (data.isPublished !== undefined) {
      if (data.isPublished === true) {
        const { data: pgRooms } = await supabase.from('rooms').select('id').eq('pg_id', id);
        const pgRoomIds = (pgRooms || []).map((r: { id: string }) => r.id);
        const { data: bookable } = pgRoomIds.length > 0
          ? await supabase
              .from('beds')
              .select('id')
              .eq('status', 'AVAILABLE')
              .in('room_id', pgRoomIds)
          : { data: [] };
        if (!bookable || bookable.length === 0) {
          return NextResponse.json(
            { error: 'Add at least one available bed before publishing. Beds get added under Rooms & Beds.' },
            { status: 409 }
          );
        }
      }
      updateData.is_published = data.isPublished;
    }
    // status / is_verified are ADMIN-only fields (moderation workflow)
    if (isAdminUser) {
      if (data.status !== undefined) updateData.status = data.status;
      if (data.isVerified !== undefined) updateData.is_verified = data.isVerified;
    }

    const { data: pg, error } = await supabase
      .from('pgs')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(pg);
  } catch (error) {
    console.error('Error updating PG:', error);
    return NextResponse.json({ error: 'Failed to update PG' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    if (!isSupabaseReady()) {
      return NextResponse.json({ error: 'Database not configured. Add real Supabase credentials to enable changes.' }, { status: 503 });
    }
    // Auth guard: only OWNER and ADMIN can delete PGs
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    // Verify the PG belongs to the owner (unless admin)
    const { data: pg, error: fetchError } = await supabase
      .from('pgs')
      .select('owner_id')
      .eq('id', id)
      .single();

    if (fetchError || !pg) {
      return NextResponse.json({ error: 'PG not found' }, { status: 404 });
    }

    if (authResult.user.role === 'OWNER' && pg.owner_id !== authResult.user.id) {
      return NextResponse.json({ error: 'Forbidden: you can only delete your own PGs' }, { status: 403 });
    }

    // Check for active bookings
    const { data: activeBookings } = await supabase
      .from('bookings')
      .select('id')
      .eq('pg_id', id)
      .in('status', ['PENDING', 'CONFIRMED', 'ACTIVE'])
      .limit(1);

    if (activeBookings && activeBookings.length > 0) {
      return NextResponse.json(
        { error: 'Cannot delete PG with active bookings. Cancel all bookings first.' },
        { status: 409 }
      );
    }

    const { error } = await supabase.from('pgs').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true, message: 'PG deleted successfully' });
  } catch (error) {
    console.error('Error deleting PG:', error);
    return NextResponse.json({ error: 'Failed to delete PG' }, { status: 500 });
  }
}
