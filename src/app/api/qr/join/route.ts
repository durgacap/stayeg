import { supabase } from '@/lib/supabase';
import { isSupabaseUnavailable } from '@/lib/supabase-helpers';
import { getDemoPGById } from '@/lib/demo-data';
import { NextRequest, NextResponse } from 'next/server';

// ---------------------------------------------------------------------------
// In-memory demo tenant store (fallback when Supabase table doesn't exist)
// ---------------------------------------------------------------------------
const demoTenants = new Map<string, Record<string, unknown>>();

function formatTenant(row: Record<string, unknown>) {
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
// Helper: fetch PG and extract ownerId
// ---------------------------------------------------------------------------
async function getPGOwner(pgId: string): Promise<string | null> {
  try {
    const { data: pg, error } = await supabase
      .from('pgs')
      .select('owner_id')
      .eq('id', pgId)
      .single();

    if (!error && pg) {
      return pg.owner_id as string;
    }

    if (isSupabaseUnavailable(error)) {
      // Fall through to demo
    } else if (error) {
      console.warn('GET PG owner supabase error, using demo fallback:', error?.message);
    }
  } catch {
    console.warn('GET PG owner supabase exception, using demo fallback');
  }

  const demoPG = getDemoPGById(pgId);
  if (demoPG) {
    return (demoPG as unknown as Record<string, unknown>).owner_id as string || null;
  }

  return null;
}

// ---------------------------------------------------------------------------
// POST /api/qr/join — QR-based tenant registration
// ---------------------------------------------------------------------------
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pgId, name, phone, email, gender, age, occupation, emergencyContact, emergencyPhone, address } = body;

    if (!pgId) {
      return NextResponse.json(
        { success: false, error: 'PG ID is required' },
        { status: 400 },
      );
    }

    if (!name || !phone) {
      return NextResponse.json(
        { success: false, error: 'Name and phone are required' },
        { status: 400 },
      );
    }

    // Look up PG to get ownerId
    const ownerId = await getPGOwner(pgId);
    if (!ownerId) {
      return NextResponse.json(
        { success: false, error: 'PG not found' },
        { status: 404 },
      );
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
        return NextResponse.json({ success: true, data: formatTenant(data) }, { status: 201 });
      }

      console.warn('POST /api/qr/join supabase error, using demo fallback:', error?.message);
    } catch {
      console.warn('POST /api/qr/join supabase exception, using demo fallback');
    }

    // Demo fallback
    const demoRecord = {
      id: `tenant-${Date.now()}`,
      ...row,
      created_at: now,
      updated_at: now,
    };
    demoTenants.set(demoRecord.id, demoRecord);
    return NextResponse.json({ success: true, data: formatTenant(demoRecord) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/qr/join error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 },
    );
  }
}
