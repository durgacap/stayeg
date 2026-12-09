import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { signToken } from '@/lib/jwt';
import { verifyPassword } from '@/lib/password';
import { getPgOpsSettings } from '@/lib/pg-ops';
import { ensureMonthRentRecord } from '@/lib/rent';
import { notifyUser } from '@/lib/user-notifications';
import {
  setAuthPassword,
  saveUserCredentials,
  getUserCredentials,
  signInWithPassword,
  findEmailByUsername,
  validatePassword,
  validateUsername,
  isUsernameAvailable,
} from '@/lib/supabase-auth';

// ---------------------------------------------------------------------------
// GET /api/qr/[pgId] — Public PG details for the QR join page
// ---------------------------------------------------------------------------

function formatJoinTenant(row: Record<string, unknown>) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    pgId: row.pg_id,
    roomId: row.room_id,
    bedId: row.bed_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    gender: row.gender,
    age: row.age ? Number(row.age) : undefined,
    occupation: row.occupation,
    emergencyContact: row.emergency_contact,
    emergencyPhone: row.emergency_phone,
    address: row.address,
    rentAmount: row.rent_amount ? Number(row.rent_amount) : undefined,
    securityDeposit: row.security_deposit ? Number(row.security_deposit) : undefined,
    checkInDate: row.check_in_date,
    checkOutDate: row.check_out_date,
    status: row.status || 'ACTIVE',
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pgId: string }> }
) {
  try {
    const { pgId } = await params;

    if (!pgId) {
      return NextResponse.json({ success: false, error: 'PG ID is required' }, { status: 400 });
    }

    try {
      // Fetch PG with rooms
      const { data: pg, error } = await supabase
        .from('pgs')
        .select(`
          id,
          owner_id,
          name,
          description,
          address,
          city,
          gender,
          price,
          security_deposit,
          amenities,
          images,
          rating,
          total_reviews,
          status,
          is_verified,
          lat,
          lng,
          created_at,
          rooms:rooms(
            id,
            room_code,
            room_type,
            floor,
            has_ac,
            has_attached_bath,
            beds:beds(
              id,
              bed_number,
              status,
              price
            )
          )
        `)
        .eq('id', pgId)
        .single();

      if (error || !pg) {
        return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
      }

      // Count available beds
      const allBeds = (pg.rooms || []).flatMap((room: { beds?: { status: string }[] }) => room.beds || []);
      const availableBeds = allBeds.filter((bed: { status: string }) => bed.status === 'AVAILABLE').length;
      const totalBeds = allBeds.length;

      // Parse comma-separated strings (NOT JSON) into arrays
      const amenitiesStr = typeof pg.amenities === 'string' ? pg.amenities : '';
      const imagesStr = typeof pg.images === 'string' ? pg.images : '';
      const amenitiesList = amenitiesStr ? amenitiesStr.split(',').filter(Boolean) : [];
      const imagesList = imagesStr ? imagesStr.split(',').filter(Boolean) : [];

      // Normalize rooms/beds to camelCase for clients (join page labels)
      type RawBed = { id: string; bed_number: number; status: string; price: number | null };
      type RawRoom = { id: string; room_code: string | null; room_type: string | null; floor: number | null; has_ac: boolean | null; has_attached_bath: boolean | null; beds: RawBed[] };
      const rooms = ((pg.rooms || []) as unknown as RawRoom[]).map((r) => ({
        id: r.id,
        roomCode: r.room_code || '',
        roomType: r.room_type || '',
        floor: r.floor,
        hasAC: !!r.has_ac,
        hasAttachedBath: !!r.has_attached_bath,
        beds: (r.beds || []).map((b) => ({
          id: b.id,
          bedNumber: b.bed_number,
          status: b.status,
          price: b.price,
        })),
      }));

      return NextResponse.json({
        success: true,
        data: {
          id: pg.id,
          ownerId: pg.owner_id,
          name: pg.name,
          description: pg.description,
          address: pg.address,
          city: pg.city,
          gender: pg.gender,
          price: pg.price,
          securityDeposit: pg.security_deposit,
          amenities: pg.amenities,
          images: pg.images,
          rating: pg.rating || 0,
          totalReviews: pg.total_reviews || 0,
          status: pg.status,
          isVerified: pg.is_verified,
          lat: pg.lat,
          lng: pg.lng,
          rooms,
          totalBeds,
          availableBeds,
          amenitiesList,
          imagesList,
        },
      });
    } catch (err) {
      console.error('GET /api/qr/[pgId] supabase exception:', err);
      return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
    }
  } catch (error) {
    console.error('GET /api/qr/[pgId] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch PG details' }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// POST /api/qr/join — QR scan → join PG
//
// One atomic, server-authoritative endpoint for the whole QR flow:
//   1. Resolve identity —
//        a) Valid Bearer token  → the already-logged-in tenant joins directly.
//        b) mode=login          → verify email/User ID + password (existing user).
//        c) mode=signup         → create a real TENANT account (real password
//                                  login, User ID, Supabase Auth) + auto-login.
//   2. Allocate a bed — the selected bed, or the first AVAILABLE bed.
//   3. Create the booking — the owner's Tenants page lists bookings, so the
//      QR-joined tenant shows up in the owner dashboard immediately.
// ---------------------------------------------------------------------------

const PUBLIC_USER_SELECT = 'id,name,email,phone,role,avatar,gender,is_verified,city,occupation,bio,created_at';

function publicUser(u: Record<string, unknown>) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    avatar: u.avatar ?? null,
    gender: u.gender ?? null,
    isVerified: u.is_verified ?? true,
    city: u.city ?? null,
    occupation: u.occupation ?? null,
    bio: u.bio ?? null,
    createdAt: u.created_at,
  };
}

/** Generate a login-friendly User ID from the tenant's name. */
function suggestUsername(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'tenant';
  return `${base}${Math.floor(1000 + Math.random() * 9000)}`;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ pgId: string }> }
) {
  try {
    const { pgId: routeParam } = await params;

    // Only handle the 'join' action
    if (routeParam !== 'join') {
      return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
    }

    const {
      pgId: bodyPgId,
      mode: rawMode,
      name: rawName,
      phone: rawPhone,
      email: rawEmail,
      password,
      userId,
      identifier,
      gender,
      occupation,
      roomId,
      bedId,
      checkInDate,
    } = body as Record<string, string | undefined>;

    const pgId = String(bodyPgId || '').trim();
    if (!pgId) {
      return NextResponse.json({ success: false, error: 'PG ID is required' }, { status: 400 });
    }

    // ── PG must exist (and be a real owner PG) ──
    const { data: pg, error: pgError } = await supabase
      .from('pgs')
      .select('id, owner_id, name, gender, price, security_deposit')
      .eq('id', pgId)
      .single();

    if (pgError || !pg) {
      return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
    }

    // ── 1. Resolve identity ──────────────────────────────────────────────
    let user: Record<string, unknown> | null = null;
    let token: string | null = null;
    const mode = String(rawMode || '').toLowerCase();

    // (a) Already logged in — the Bearer token identifies the tenant and
    //     their profile is used as-is ("find their profile").
    const session = await requireSession(request).catch(() => ({ error: undefined, user: null }) as never);
    const sessionUser = (session as { user?: Record<string, unknown> | null }).user;

    if (sessionUser?.id) {
      user = sessionUser;
    } else if (mode === 'login') {
      // (b) Existing user logs in with email / User ID + password
      const pwd = String(password || '');
      const id = String(identifier || rawEmail || '').trim();
      if (!id || !pwd) {
        return NextResponse.json(
          { success: false, error: 'Enter your email / User ID and password to continue', code: 'CREDENTIALS_REQUIRED' },
          { status: 400 }
        );
      }

      let email = '';
      if (id.includes('@')) {
        email = id.toLowerCase();
      } else {
        const ledgerEmail = await findEmailByUsername(id);
        if (ledgerEmail) email = ledgerEmail.toLowerCase();
      }
      if (!email) {
        return NextResponse.json(
          { success: false, error: 'Account not found. Check your email / User ID.', code: 'USER_NOT_FOUND' },
          { status: 404 }
        );
      }

      const { data: found } = await supabase
        .from('users')
        .select(PUBLIC_USER_SELECT)
        .eq('email', email)
        .limit(1);
      user = found?.[0] || null;

      if (!user) {
        return NextResponse.json(
          { success: false, error: 'Account not found. Check your email / User ID.', code: 'USER_NOT_FOUND' },
          { status: 404 }
        );
      }

      const auth = await signInWithPassword(email, pwd);
      if (!auth.ok) {
        // Ledger fallback (same self-heal pattern as /api/auth/login)
        let ledgerOk = false;
        try {
          const ledger = await getUserCredentials(String(user.id));
          if (ledger?.passwordHash) {
            // verifyPassword imported at top
            ledgerOk = await verifyPassword(pwd, ledger.passwordHash);
            if (ledgerOk) void setAuthPassword(email, pwd).catch(() => {});
          }
        } catch { /* ignore */ }
        if (!ledgerOk) {
          return NextResponse.json(
            { success: false, error: 'That password did not match. Please try again.', code: 'INVALID_PASSWORD' },
            { status: 401 }
          );
        }
      }

      // Phone-only OTP users may have no email column value — ensure identity fields
      if (!user.email && email) user.email = email;

      token = await signToken({
        userId: String(user.id),
        email: String(user.email || email),
        role: String(user.role || 'TENANT'),
      });
    } else {
      // (c) New account — real signup with password
      const pwd = String(password || '');
      const name = String(rawName || '').trim();
      const phone = String(rawPhone || '').trim();
      const email = rawEmail ? String(rawEmail).toLowerCase().trim() : '';

      if (!name) {
        return NextResponse.json({ success: false, error: 'Your full name is required' }, { status: 400 });
      }
      if (!email && !phone) {
        return NextResponse.json({ success: false, error: 'Email or phone number is required' }, { status: 400 });
      }
      if (!pwd || pwd.length < 8) {
        return NextResponse.json(
          { success: false, error: 'Password must be at least 8 characters — you will use it to log in', code: 'WEAK_PASSWORD' },
          { status: 400 }
        );
      }
      const pwCheck = validatePassword(pwd);
      if (!pwCheck.ok) {
        return NextResponse.json({ success: false, error: pwCheck.message, code: 'WEAK_PASSWORD' }, { status: 400 });
      }

      // Duplicates → steer the user to the login tab instead of failing silently
      if (email) {
        const { data: dupeEmail } = await supabase.from('users').select('id').eq('email', email).limit(1);
        if (dupeEmail && dupeEmail.length > 0) {
          return NextResponse.json(
            { success: false, error: 'An account with this email already exists — switch to "I already have an account" to log in.', code: 'ACCOUNT_EXISTS' },
            { status: 409 }
          );
        }
      }
      if (phone) {
        const { data: dupePhone } = await supabase.from('users').select('id').eq('phone', phone).limit(1);
        if (dupePhone && dupePhone.length > 0) {
          return NextResponse.json(
            { success: false, error: 'An account with this phone number already exists — switch to "I already have an account" to log in.', code: 'ACCOUNT_EXISTS' },
            { status: 409 }
          );
        }
      }

      // User ID (username) — auto-suggested, validated if provided
      const username = String(userId || '').trim() || suggestUsername(name);
      const unameCheck = validateUsername(username);
      if (!unameCheck.ok) {
        return NextResponse.json({ success: false, error: unameCheck.message, code: 'INVALID_USERNAME' }, { status: 400 });
      }
      if (!(await isUsernameAvailable(username))) {
        return NextResponse.json(
          { success: false, error: 'That User ID is already taken. Please choose another one.', code: 'USERNAME_TAKEN' },
          { status: 409 }
        );
      }

      const insertPayload: Record<string, unknown> = {
        name,
        email: email || null,
        phone: phone || null,
        role: 'TENANT',
        gender: gender || null,
        occupation: occupation || null,
        is_verified: true,
        is_approved: true,
      };

      const r = await supabase
        .from('users')
        .insert(insertPayload)
        .select(PUBLIC_USER_SELECT)
        .single();
      const inserted = r.data as Record<string, unknown> | null;
      const insertErr = r.error;
      if (insertErr || !inserted) {
        console.error('QR join signup insert error:', insertErr?.message);
        return NextResponse.json({ success: false, error: 'Could not create your account. Please try again.' }, { status: 500 });
      }
      user = inserted;

      // Real password login via Supabase Auth + username ledger
      if (email) {
        const authResult = await setAuthPassword(email, pwd);
        if (authResult.ok) {
          await saveUserCredentials(String(user.id), {
            username,
            email,
            authUserId: authResult.data.authUserId,
          }).catch(() => null);
        } else {
          console.error('QR join setAuthPassword error:', authResult.code, authResult.message);
        }
      }

      token = await signToken({
        userId: String(user.id),
        email: String(user.email || email),
        role: 'TENANT',
      });
    }

    if (!user?.id) {
      return NextResponse.json({ success: false, error: 'Could not identify you. Please try again.' }, { status: 401 });
    }

    // ── 2. Allocate a bed (selected bed, else first AVAILABLE) ───────────
    let assignedBed: { id: string; bed_number: number; room_id: string } | null = null;
    let assignedRoomId = roomId ? String(roomId) : null;

    if (bedId) {
      const { data: bed } = await supabase
        .from('beds')
        .select('id, bed_number, status, room_id, room:rooms(id, pg_id)')
        .eq('id', String(bedId))
        .single();
      const bedRoom = (bed as unknown as { room?: { id?: string; pg_id?: string } } | null)?.room;
      if (!bed) {
        return NextResponse.json({ success: false, error: 'Selected bed not found' }, { status: 404 });
      }
      if (bedRoom?.pg_id !== pgId) {
        return NextResponse.json({ success: false, error: 'Selected bed does not belong to this PG' }, { status: 400 });
      }
      if (bed.status === 'OCCUPIED') {
        return NextResponse.json(
          { success: false, error: 'That bed was just taken by someone else — please pick another bed.', code: 'BED_TAKEN' },
          { status: 409 }
        );
      }
      assignedBed = { id: bed.id, bed_number: Number(bed.bed_number), room_id: bed.room_id };
      assignedRoomId = bed.room_id;
    } else {
      // Auto-allocate the first AVAILABLE bed in this PG
      const { data: rooms } = await supabase
        .from('rooms')
        .select('id, beds(bed_number, status, id)')
        .eq('pg_id', pgId)
        .order('floor', { ascending: true });

      for (const room of rooms || []) {
        const free = ((room as unknown as { beds: { id: string; bed_number: number; status: string }[] }).beds || [])
          .filter((b) => b.status === 'AVAILABLE')
          .sort((a, b) => a.bed_number - b.bed_number)[0];
        if (free) {
          assignedBed = { id: free.id, bed_number: Number(free.bed_number), room_id: room.id };
          assignedRoomId = room.id;
          break;
        }
      }

      if (!assignedBed) {
        // bookings.bed_id is NOT NULL — a join without a bed cannot be recorded,
        // and we never silently create beds in an owner-managed PG.
        return NextResponse.json(
          { success: false, error: 'This PG is currently full — all beds are taken. Please contact the owner or explore other PGs.', code: 'PG_FULL' },
          { status: 409 }
        );
      }
    }

    // ── 3. Create the booking (owner dashboard "Tenants" lists bookings) ─
    // Onboarding approval mode: PGs with auto-approve OFF place the tenant in
    // PENDING — the owner approves/rejects from Tenants → "Approvals".
    const opsSettings = await getPgOpsSettings(pgId);
    const bookingStatus = opsSettings.autoApprove ? 'ACTIVE' : 'PENDING';

    const checkIn = checkInDate ? new Date(String(checkInDate)).toISOString() : new Date().toISOString();
    const bookingRow = {
      user_id: String(user.id),
      pg_id: pgId,
      bed_id: assignedBed?.id ?? null,
      check_in_date: checkIn,
      advance_paid: 0,
      status: bookingStatus,
    };

    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .insert(bookingRow)
      .select(`
        id, user_id, pg_id, bed_id, check_in_date, status, advance_paid, created_at,
        bed:beds(id, bed_number, room_id, room:rooms(id, room_code, room_type, floor))
      `)
      .single();

    if (bookingError || !booking) {
      console.error('QR join booking error:', bookingError?.message);
      return NextResponse.json(
        { success: false, error: 'Could not complete your check-in. Please try again.' },
        { status: 500 }
      );
    }

    // Mark the bed occupied so nobody else can take it
    if (assignedBed) {
      await supabase.from('beds').update({ status: 'OCCUPIED' }).eq('id', assignedBed.id);
    }

    // ── Rent tracking starts NOW (auto-approve stays only) ──────────────
    // Every active tenant gets this month's PENDING rent record immediately —
    // the owner's Rent page shows who owes what without any manual setup.
    if (bookingStatus === 'ACTIVE') {
      try {
        const ops = await getPgOpsSettings(pgId);
        let amount = 0;
        if (assignedBed) {
          const { data: bedRow } = await supabase
            .from('beds')
            .select('price')
            .eq('id', assignedBed.id)
            .single();
          amount = Number((bedRow as { price?: number } | null)?.price) || 0;
        }
        if (!amount && Number(pg.price) > 0) amount = Number(pg.price);
        if (amount > 0) {
          await ensureMonthRentRecord({
            userId: String(user.id),
            pgId,
            amount,
            dueDay: ops.rentDueDay,
          });
        }
      } catch (e) {
        console.error('QR join rent record failed (non-fatal):', e);
      }
    }

    // Owner notifications — the owner must KNOW what is happening on their PG
    try {
      const tenantLabel = String(user.name || user.email || user.phone || 'A tenant');
      if (bookingStatus === 'PENDING') {
        await notifyUser(
          String(pg.owner_id),
          'Approval needed — new tenant request',
          `${tenantLabel} filled the joining form for ${pg.name}${assignedBed ? ` (bed #${assignedBed.bed_number})` : ''} and is waiting for your approval.`,
          'WARNING',
          { kind: 'tenant-approval-needed', pgId, bookingId: booking.id, tenantId: String(user.id) }
        );
      } else {
        await notifyUser(
          String(pg.owner_id),
          'New tenant joined',
          `${tenantLabel} checked in to ${pg.name}${assignedBed ? ` — bed #${assignedBed.bed_number}` : ''} via QR. Rent tracking starts automatically.`,
          'SUCCESS',
          { kind: 'tenant-joined', pgId, bookingId: booking.id, tenantId: String(user.id) }
        );
      }
    } catch { /* notifications must never block a join */ }

    // Owner activity feed
    try {
      await supabase.from('activity_log').insert({
        owner_id: pg.owner_id,
        action: 'TENANT_ADDED',
        details: `Tenant ${user.name || user.email || user.id} joined ${pg.name} via QR check-in${assignedBed ? ` — bed #${assignedBed.bed_number}` : ''}`,
      });
    } catch { /* logging must never block a join */ }

    return NextResponse.json(
      {
        success: true,
        data: {
          user: publicUser(user),
          token,
          isNewAccount: !sessionUser?.id && mode !== 'login',
          booking: {
            id: booking.id,
            pgId: booking.pg_id,
            pgName: pg.name,
            bedId: booking.bed_id,
            bedNumber: (booking as unknown as { bed?: { bed_number: number } | null }).bed?.bed_number ?? assignedBed?.bed_number ?? null,
            roomId: assignedRoomId,
            checkInDate: booking.check_in_date,
            status: booking.status,
            requiresApproval: booking.status === 'PENDING',
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/qr/join error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
