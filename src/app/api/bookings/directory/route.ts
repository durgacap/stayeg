/**
 * POST /api/bookings/directory
 *
 * FREE instant booking for directory listings (the 2,400+ PG catalog).
 *
 * StayEg is a FREE booking platform: the tenant pays ₹0 to StayEg — rent and
 * deposit are settled directly with the PG at move-in. This endpoint makes
 * "Book / Enquire" on directory listings a REAL booking instead of a lead:
 *
 *   1. Loads the directory listing (pg_directory_imports).
 *   2. Finds — or materializes — the matching row in `pgs` (linked via
 *      `source_directory_id`), including rooms + beds for the requested
 *      sharing type. Unclaimed listings are platform-managed: owner_id is
 *      the system actor until an owner claims the listing.
 *   3. Atomically claims a FREE bed (compare-and-swap, same protection as
 *      POST /api/bookings so concurrent requests can never double-book).
 *   4. Inserts the booking (status PENDING, advance_paid 0) and returns the
 *      confirmation payload the UI renders as a success screen.
 *
 * Body: { directoryId, sharing, moveInDate, name?, phone?, message? }
 *   sharing: 'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING' | 'ANY'
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabaseAdmin, supabase } from '@/lib/supabase';

const db = supabaseAdmin || supabase;

const SHARING_LABEL: Record<string, string> = {
  SINGLE: 'Single Room',
  TWO_SHARING: '2 Sharing',
  THREE_SHARING: '3 Sharing',
  FOUR_SHARING: '4+ / Dormitory',
};

const ROOM_TYPE_BY_SHARING: Record<string, string> = {
  SINGLE: 'SINGLE',
  TWO_SHARING: 'DOUBLE',
  THREE_SHARING: 'TRIPLE',
  FOUR_SHARING: 'DORMITORY',
};

// Safety cap — directory availability estimates can be inflated; never
// materialize more than 8 beds per sharing type.
const MAX_BEDS_PER_SHARING = 8;

function getSystemActorIdSync(): string {
  return 'admin-1';
}

async function getActorId(): Promise<string> {
  try {
    const { data } = await db.from('users').select('id').eq('role', 'ADMIN').limit(1);
    return data?.[0]?.id || getSystemActorIdSync();
  } catch {
    return getSystemActorIdSync();
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json().catch(() => ({}));
    const directoryId = String(body.directoryId || '');
    const sharing = String(body.sharing || 'ANY').toUpperCase();
    const moveInDate = String(body.moveInDate || '');
    const contactName = String(body.name || authResult.user.name || '').trim();
    const userPhone = 'phone' in authResult.user ? String((authResult.user as unknown as Record<string, unknown>).phone || '') : '';
    const contactPhone = String(body.phone || userPhone || '').trim();
    const message = String(body.message || '').trim();

    if (!directoryId) {
      return NextResponse.json({ error: 'directoryId is required' }, { status: 400 });
    }
    if (!moveInDate || isNaN(new Date(moveInDate).getTime())) {
      return NextResponse.json({ error: 'A valid move-in date is required' }, { status: 400 });
    }

    /* ── 0) Direct owner-PG resolution ──
       Owner-created listings (joined to Explore from the pgs table) pass
       their real pgs id as directoryId. Book against the REAL inventory
       directly — no directory materialization and no synthetic rooms. */
    let ownerPg: { id: string; name: string; price: number | null } | null = null;
    {
      const { data: directPg } = await db
        .from('pgs')
        .select('id, name, price')
        .eq('id', directoryId)
        .maybeSingle();
      if (directPg) ownerPg = directPg;
    }

    /* ── 1) Load the directory listing (skipped for direct owner PGs) ── */
    let dirRow: {
      id: string;
      pg_name: string;
      area: string | null;
      address: string | null;
      category: string | null;
      rating_numeric: number | null;
      reviews_numeric: number | null;
      phone: string | null;
      verified_price: number | null;
      directory_status: string;
      claim_code: string | null;
      claimed_by_user_id: string | null;
      promoted_pg_id: string | null;
    } | null = null;

    if (!ownerPg) {
      const { data: dirRowData, error: dirError } = await db
        .from('pg_directory_imports')
        .select('id, pg_name, area, address, category, rating_numeric, reviews_numeric, phone, verified_price, directory_status, claim_code, claimed_by_user_id, promoted_pg_id')
        .eq('id', directoryId)
        .maybeSingle();

      if (dirError || !dirRowData) {
        return NextResponse.json({ error: 'Listing not found. It may have been removed.' }, { status: 404 });
      }
      dirRow = dirRowData;
    }

    /* ── 2) Find or materialize the platform PG row ── */
    let pgId: string | null = ownerPg?.id ?? null;

    if (!pgId && dirRow) {

    // 2a) Explicit promotion link (owner onboarded manually)
    if (dirRow.promoted_pg_id) {
      const { data: promoted } = await db.from('pgs').select('id').eq('id', dirRow.promoted_pg_id).maybeSingle();
      if (promoted) pgId = promoted.id;
    }

    // 2b) Already materialized from a previous booking / import
    if (!pgId) {
      const { data: existingPg } = await db
        .from('pgs')
        .select('id')
        .eq('source_directory_id', directoryId)
        .limit(1)
        .maybeSingle();
      if (existingPg) pgId = existingPg.id;
    }

    // 2c) Materialize now (idempotent: unique per source_directory_id)
    if (!pgId) {
      const actor = await getActorId();
      const gender =
        /girls|ladies|women|female/i.test(dirRow.category || '')
          ? 'FEMALE'
          : /boys|gents|men|male/i.test(dirRow.category || '')
            ? 'MALE'
            : 'UNISEX';

      const { data: createdPg, error: createPgError } = await db
        .from('pgs')
        .insert({
          name: dirRow.pg_name,
          owner_id: actor,
          description: `Listing synced from the StayEg directory (${dirRow.area || 'Bangalore'}). ${dirRow.directory_status === 'UNVERIFIED' ? 'Owner verification is in progress.' : 'Listing details sourced from the StayEg directory.'}`,
          address: dirRow.address || dirRow.area || 'Bangalore',
          city: 'Bangalore',
          area: dirRow.area || '',
          gender,
          price: dirRow.verified_price || 0,
          security_deposit: 0,
          amenities: 'wifi',
          images: '',
          rating: dirRow.rating_numeric || 0,
          total_reviews: dirRow.reviews_numeric || 0,
          status: 'APPROVED',
          is_verified: false,
          is_claimed: false,
          claim_code: dirRow.claim_code || '',
          phone: dirRow.phone || '',
          source_directory_id: directoryId,
        })
        .select('id')
        .single();

      if (createPgError || !createdPg) {
        // Race: another request materialized it first — fetch again
        const { data: retryPg } = await db
          .from('pgs')
          .select('id')
          .eq('source_directory_id', directoryId)
          .limit(1)
          .maybeSingle();
        if (!retryPg) {
          console.error('directory booking materialize error:', createPgError?.message);
          return NextResponse.json({ error: 'Could not prepare this PG for booking. Please try again.' }, { status: 500 });
        }
        pgId = retryPg.id;
      } else {
        pgId = createdPg.id;
      }
    }
    }

    /* ── 3) Ensure rooms + beds exist for the requested sharing type ── */
    const { data: rooms } = await db.from('rooms').select('id, room_type, room_code').eq('pg_id', pgId);

    // Build the per-sharing price table for this listing. Directory listings
    // estimate from verified_price; owner-created PGs use their REAL rent —
    // and real beds already carry the owner's price on the bed row.
    const basePrice = ownerPg ? ownerPg.price || 0 : dirRow?.verified_price || 0;
    const priceFor = (s: string): number => {
      switch (s) {
        case 'SINGLE': return Math.round((basePrice * 1.6) / 50) * 50;
        case 'TWO_SHARING': return Math.round((basePrice * 1.25) / 50) * 50;
        case 'THREE_SHARING': return Math.round((basePrice / 50) * 50);
        case 'FOUR_SHARING': return Math.round((basePrice * 0.8) / 50) * 50;
        default: return basePrice;
      }
    };

    const ensureSharing = async (s: string): Promise<{ roomId: string; price: number } | null> => {
      const roomType = ROOM_TYPE_BY_SHARING[s];
      const existing = (rooms || []).filter((r) => r.room_type === roomType);
      if (existing.length > 0) {
        // A PG can have SEVERAL rooms of the same sharing type — the first
        // may already be full. Prefer one that still has a free bed; fall
        // back to the first room of the type (directory listings can grow a
        // synthetic bed there).
        for (const room of existing) {
          const { count: freeInRoom } = await db
            .from('beds')
            .select('id', { count: 'exact', head: true })
            .eq('room_id', room.id)
            .eq('status', 'AVAILABLE');
          if ((freeInRoom ?? 0) > 0) return { roomId: room.id, price: priceFor(s) };
        }
        return { roomId: existing[0].id, price: priceFor(s) };
      }

      // Owner-created PGs: the owner manages rooms/beds in their dashboard —
      // never synthesize rooms or inventory for real owner listings.
      if (ownerPg || !dirRow) return null;

      const { data: room, error: roomError } = await db
        .from('rooms')
        .insert({
          pg_id: pgId!,
          room_code: `${s === 'SINGLE' ? 'S' : s === 'TWO_SHARING' ? 'D' : s === 'THREE_SHARING' ? 'T' : 'DX'}-${String((rooms || []).length + 1).padStart(2, '0')}`,
          room_type: roomType,
          floor: 1,
        })
        .select('id')
        .single();
      if (roomError || !room) return null;

      const bedCount = Math.min(Math.max(2, Math.ceil((dirRow.reviews_numeric || 10) / 12) + 2), MAX_BEDS_PER_SHARING);
      const bedRows = Array.from({ length: bedCount }, (_, i) => ({
        room_id: room.id,
        bed_number: i + 1,
        status: 'AVAILABLE',
        price: priceFor(s),
      }));
      await db.from('beds').insert(bedRows);

      return { roomId: room.id, price: priceFor(s) };
    };

    // Resolve the requested sharing (or ANY → cheapest sharing that has a free bed)
    const sharingOrder = sharing === 'ANY'
      ? ['THREE_SHARING', 'FOUR_SHARING', 'TWO_SHARING', 'SINGLE']
      : [sharing];

    let claimed: { bookingId: string; bedId: string; roomId: string; rent: number; sharing: string; sharingLabel: string; bedNumber: number; roomCode: string } | null = null;
    let lastError: string | null = null;

    for (const s of sharingOrder) {
      if (!['SINGLE', 'TWO_SHARING', 'THREE_SHARING', 'FOUR_SHARING'].includes(s)) continue;
      const ensured = await ensureSharing(s);
      if (!ensured) { lastError = 'Could not prepare rooms for this PG'; continue; }

      // Platform-managed capacity growth (directory listings ONLY): directory
      // availability is an ESTIMATE (the PG confirms the slot at move-in), so
      // when every materialized bed is taken but the listing still advertises
      // vacancy, materialize one more bed instead of hard-failing. Hard cap
      // MAX_BEDS_PER_SHARING keeps synthetic inventory bounded. Owner-created
      // PGs hold REAL inventory — never grown synthetically.
      if (!ownerPg) {
      const { count: availableBeds } = await db
        .from('beds')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', ensured.roomId)
        .eq('status', 'AVAILABLE');
      if (!availableBeds) {
        const { count: totalBedsInRoom } = await db
          .from('beds')
          .select('id', { count: 'exact', head: true })
          .eq('room_id', ensured.roomId);
        if ((totalBedsInRoom ?? 0) < MAX_BEDS_PER_SHARING) {
          const { data: lastBed } = await db
            .from('beds')
            .select('bed_number')
            .eq('room_id', ensured.roomId)
            .order('bed_number', { ascending: false })
            .limit(1)
            .maybeSingle();
          await db.from('beds').insert({
            room_id: ensured.roomId,
            bed_number: (lastBed?.bed_number ?? 0) + 1,
            status: 'AVAILABLE',
            price: ensured.price,
          });
        }
      }
      }

      // Fetch one free bed in this room
      const { data: freeBed } = await db
        .from('beds')
        .select('id, bed_number, price')
        .eq('room_id', ensured.roomId)
        .eq('status', 'AVAILABLE')
        .order('bed_number', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!freeBed) { lastError = 'This sharing type is fully reserved right now — try another room type'; continue; }

      // Atomic compare-and-swap bed claim (same as POST /api/bookings)
      const { data: claimBed } = await db
        .from('beds')
        .update({ status: 'OCCUPIED' })
        .eq('id', freeBed.id)
        .neq('status', 'OCCUPIED')
        .select('id')
        .maybeSingle();

      if (!claimBed) { lastError = 'This bed was just taken. Please try again.'; continue; }

      const { data: roomRow } = await db.from('rooms').select('room_code').eq('id', ensured.roomId).single();

      const { data: booking, error: bookingError } = await db
        .from('bookings')
        .insert({
          user_id: authResult.user.id,
          pg_id: pgId,
          bed_id: freeBed.id,
          check_in_date: new Date(moveInDate).toISOString(),
          advance_paid: 0, // FREE booking — nothing is charged on the platform
        })
        .select('id, status, check_in_date, created_at')
        .single();

      if (bookingError || !booking) {
        // Roll back the claim so the bed isn't stranded
        await db.from('beds').update({ status: 'AVAILABLE' }).eq('id', freeBed.id);
        console.error('directory booking insert error:', bookingError?.message);
        lastError = 'Could not create the booking. Please try again.';
        continue;
      }

      claimed = {
        bookingId: booking.id,
        bedId: freeBed.id,
        roomId: ensured.roomId,
        rent: freeBed.price ?? ensured.price,
        sharing: s,
        sharingLabel: SHARING_LABEL[s] || s,
        bedNumber: freeBed.bed_number,
        roomCode: roomRow?.room_code || '',
      };
      break;
    }

    if (!claimed) {
      return NextResponse.json(
        { error: lastError || 'No beds available for the selected sharing type.' },
        { status: 409 }
      );
    }

    /* ── 4) Store contact details on the booking metadata ledger + notify ── */
    const pgDisplayName = ownerPg?.name || dirRow?.pg_name || 'the PG';
    try {
      const actor = await getActorId();
      await db.from('activity_log').insert({
        owner_id: actor,
        action: 'DIRECTORY_BOOKING',
        entity_type: 'BOOKING',
        entity_id: claimed.bookingId,
        details: JSON.stringify({
          directoryId,
          directoryName: pgDisplayName,
          sharing: claimed.sharing,
          moveInDate,
          contactName,
          contactPhone,
          message,
          rent: claimed.rent,
          platformFee: 0,
          freeBooking: true,
        }),
      });
    } catch { /* non-fatal */ }

    // Tenant notification (activity_log-backed notification center)
    try {
      const { sendNotification } = await import('@/lib/notifications');
      await sendNotification({
        userId: authResult.user.id,
        title: 'Booking confirmed 🎉',
        message: `Your FREE booking at ${pgDisplayName} is confirmed for ${new Date(moveInDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. Pay ₹0 now — settle rent directly with the PG at move-in.`,
        type: 'BOOKING_CONFIRMED',
      });
    } catch { /* non-fatal */ }

    const { data: pgRow } = await db
      .from('pgs')
      .select('id, name, address, area, city, images, phone')
      .eq('id', pgId)
      .single();

    return NextResponse.json(
      {
        success: true,
        booking: {
          id: claimed.bookingId,
          status: 'PENDING',
          checkInDate: new Date(moveInDate).toISOString(),
          advancePaid: 0,
          platformFee: 0,
          freeBooking: true,
        },
        pg: pgRow
          ? {
              id: pgRow.id,
              name: pgRow.name,
              address: pgRow.address,
              area: pgRow.area,
              city: pgRow.city,
              images: typeof pgRow.images === 'string' ? pgRow.images.split(',').filter(Boolean) : [],
              phone: pgRow.phone || '',
            }
          : null,
        bed: {
          sharing: claimed.sharing,
          sharingLabel: claimed.sharingLabel,
          bedNumber: claimed.bedNumber,
          roomCode: claimed.roomCode,
          monthlyRent: claimed.rent,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/bookings/directory error:', error);
    return NextResponse.json({ error: 'Booking failed. Please try again.' }, { status: 500 });
  }
}
