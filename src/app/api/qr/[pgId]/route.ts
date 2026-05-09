import { supabase } from '@/lib/supabase';
import { isSupabaseUnavailable } from '@/lib/supabase-helpers';
import { getDemoPGById } from '@/lib/demo-data';
import { NextRequest, NextResponse } from 'next/server';

// ---------------------------------------------------------------------------
// In-memory demo tenant store (shared fallback for join)
// ---------------------------------------------------------------------------
const demoJoinTenants = new Map<string, Record<string, unknown>>();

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

// ---------------------------------------------------------------------------
// Helper: fetch PG owner by pgId
// ---------------------------------------------------------------------------
async function getPGOwner(pgId: string): Promise<string | null> {
  try {
    const { data: pg, error } = await supabase
      .from('pgs')
      .select('owner_id')
      .eq('id', pgId)
      .single();

    if (!error && pg) return pg.owner_id as string;
    if (isSupabaseUnavailable(error)) { /* fall through */ }
    else { console.warn('QR join: supabase PG owner lookup error, using demo:', error?.message); }
  } catch {
    console.warn('QR join: supabase PG owner lookup exception, using demo');
  }

  const demoPG = getDemoPGById(pgId);
  if (demoPG) return (demoPG as unknown as Record<string, unknown>).owner_id as string || null;
  return null;
}

// POST /api/qr/join — Handle QR tenant registration
// Note: Next.js routes /api/qr/join through this dynamic route handler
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

    const body = await request.json();
    const { pgId, name, phone, email, gender, age, occupation, emergencyContact, emergencyPhone, address } = body;

    if (!pgId) {
      return NextResponse.json({ success: false, error: 'PG ID is required' }, { status: 400 });
    }
    if (!name || !phone) {
      return NextResponse.json({ success: false, error: 'Name and phone are required' }, { status: 400 });
    }

    const ownerId = await getPGOwner(pgId);
    if (!ownerId) {
      return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const row = {
      owner_id: ownerId,
      pg_id: pgId,
      room_id: null,
      bed_id: null,
      name,
      email: email || null,
      phone,
      gender: gender || null,
      age: age ? Number(age) : null,
      occupation: occupation || null,
      emergency_contact: emergencyContact || null,
      emergency_phone: emergencyPhone || null,
      address: address || null,
      rent_amount: null,
      security_deposit: null,
      check_in_date: now,
      check_out_date: null,
      status: 'ACTIVE',
      notes: 'Joined via QR code scan',
    };

    // Try Supabase first
    try {
      const { data, error } = await supabase
        .from('tenants')
        .insert(row)
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ success: true, data: formatJoinTenant(data) }, { status: 201 });
      }
      console.warn('POST /api/qr/join supabase error, using demo fallback:', error?.message);
    } catch {
      console.warn('POST /api/qr/join supabase exception, using demo fallback');
    }

    // Demo fallback
    const demoRecord = { id: `tenant-${Date.now()}`, ...row, created_at: now, updated_at: now };
    demoJoinTenants.set(demoRecord.id, demoRecord);
    return NextResponse.json({ success: true, data: formatJoinTenant(demoRecord) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/qr/join error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// GET /api/qr/[pgId] - Get PG details for QR join page
// Also handles POST /api/qr/join for tenant registration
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
        if (isSupabaseUnavailable(error) || !pg) {
          const demoPG = getDemoPGById(pgId);
          if (demoPG) {
            return NextResponse.json({ success: true, data: demoPG });
          }
          return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
        }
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
          rooms: pg.rooms || [],
          totalBeds,
          availableBeds,
          amenitiesList,
          imagesList,
        },
      });
    } catch (err) {
      if (isSupabaseUnavailable(err)) {
        const demoPG = getDemoPGById(pgId);
        if (demoPG) {
          return NextResponse.json({ success: true, data: demoPG });
        }
        return NextResponse.json({ success: false, error: 'PG not found' }, { status: 404 });
      }
      throw err;
    }
  } catch (error) {
    console.error('GET /api/qr/[pgId] error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch PG details' }, { status: 500 });
  }
}
