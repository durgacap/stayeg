import { supabase } from '@/lib/supabase';
import { isSupabaseUnavailable } from '@/lib/supabase-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

// In-memory demo store for pg_owner_profiles (fallback when Supabase table doesn't exist)
const demoOwnerProfiles = new Map<string, Record<string, unknown>>();

function formatProfile(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    ownerType: row.owner_type || 'INDIVIDUAL',
    yearsOfExperience: Number(row.years_of_experience) || 0,
    totalPGs: Number(row.total_pgs) || 0,
    preferredAreas: row.preferred_areas || '',
    emergencyContact: row.emergency_contact || '',
    emergencyPhone: row.emergency_phone || '',
    idProofType: row.id_proof_type || 'AADHAAR',
    idProofNumber: row.id_proof_number || '',
    profileCompleted: Boolean(row.profile_completed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /api/pg-owner-profile?userId=xxx — Fetch owner profile (self or ADMIN only)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    const { searchParams } = request.nextUrl;
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 }
      );
    }

    // Security: users may only read their own profile; ADMIN can read any
    if (auth.user.role !== 'ADMIN' && userId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: you can only view your own owner profile' },
        { status: 403 }
      );
    }

    // Try Supabase first
    try {
      const { data, error } = await supabase
        .from('pg_owner_profiles')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!error && data) {
        return NextResponse.json({ success: true, data: formatProfile(data) });
      }

      // No row found — return empty (not an error)
      if (error && (error.code === 'PGRST116' || error.message?.includes('no rows'))) {
        return NextResponse.json({ success: true, data: null });
      }

      // Table not found or other Supabase error — fall through to demo
      if (isSupabaseUnavailable(error)) {
        // fall through
      } else {
        console.warn('GET /api/pg-owner-profile supabase error, using demo fallback:', error?.message);
        // fall through to demo
      }
    } catch (supabaseErr) {
      // Network error, invalid client, etc. — fall through to demo
      console.warn('GET /api/pg-owner-profile supabase exception, using demo fallback');
    }

    // Demo fallback
    const demo = demoOwnerProfiles.get(userId) || null;
    return NextResponse.json({ success: true, data: demo ? formatProfile(demo) : null });
  } catch (error) {
    console.error('GET /api/pg-owner-profile error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/pg-owner-profile — Create owner profile (self or ADMIN only)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    const body = await request.json();
    const { userId: requestedUserId } = body;
    // Security: the profile owner is always the authenticated user (ADMIN may act for others)
    const userId = auth.user.role === 'ADMIN' && requestedUserId ? requestedUserId : auth.user.id;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 }
      );
    }

    const row = {
      user_id: userId,
      owner_type: body.ownerType || 'INDIVIDUAL',
      years_of_experience: Number(body.yearsOfExperience) || 0,
      total_pgs: Number(body.totalPGs) || 0,
      preferred_areas: body.preferredAreas || '',
      emergency_contact: body.emergencyContact || '',
      emergency_phone: body.emergencyPhone || '',
      id_proof_type: body.idProofType || 'AADHAAR',
      id_proof_number: body.idProofNumber || '',
      profile_completed: Boolean(body.profileCompleted),
    };

    // Try Supabase first
    try {
      const { data, error } = await supabase
        .from('pg_owner_profiles')
        .insert(row)
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ success: true, data: formatProfile(data) }, { status: 201 });
      }

      if (error?.code === '23505') {
        return NextResponse.json(
          { success: false, error: 'Profile already exists. Use PUT to update.' },
          { status: 409 }
        );
      }

      // Table not found or other error — fall through to demo
      console.warn('POST /api/pg-owner-profile supabase error, using demo fallback:', error?.message);
    } catch (supabaseErr) {
      console.warn('POST /api/pg-owner-profile supabase exception, using demo fallback');
    }

    // Demo fallback
    const demoRecord = {
      id: `profile-${Date.now()}`,
      ...row,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    demoOwnerProfiles.set(userId, demoRecord);
    return NextResponse.json({ success: true, data: formatProfile(demoRecord) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/pg-owner-profile error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT /api/pg-owner-profile — Update owner profile (self or ADMIN only)
export async function PUT(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    const body = await request.json();
    const { userId: requestedUserId } = body;
    const userId = auth.user.role === 'ADMIN' && requestedUserId ? requestedUserId : auth.user.id;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    const fieldMap: Record<string, string> = {
      ownerType: 'owner_type',
      yearsOfExperience: 'years_of_experience',
      totalPGs: 'total_pgs',
      preferredAreas: 'preferred_areas',
      emergencyContact: 'emergency_contact',
      emergencyPhone: 'emergency_phone',
      idProofType: 'id_proof_type',
      idProofNumber: 'id_proof_number',
      profileCompleted: 'profile_completed',
    };

    for (const [camel, snake] of Object.entries(fieldMap)) {
      if (body[camel] !== undefined) {
        updateData[snake] = body[camel];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, error: 'No fields to update' },
        { status: 400 }
      );
    }

    // Try Supabase first
    try {
      const { data, error } = await supabase
        .from('pg_owner_profiles')
        .update(updateData)
        .eq('user_id', userId)
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ success: true, data: formatProfile(data) });
      }

      // Table not found or other error — fall through to demo
      console.warn('PUT /api/pg-owner-profile supabase error, using demo fallback:', error?.message);
    } catch (supabaseErr) {
      console.warn('PUT /api/pg-owner-profile supabase exception, using demo fallback');
    }

    // Demo fallback — create if not exists, otherwise update
    const existing = demoOwnerProfiles.get(userId);
    if (existing) {
      Object.assign(existing, updateData, { updated_at: new Date().toISOString() });
      return NextResponse.json({ success: true, data: formatProfile(existing) });
    }

    // Create new in demo mode
    const demoRecord = {
      id: `profile-${Date.now()}`,
      user_id: userId,
      ...updateData,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    demoOwnerProfiles.set(userId, demoRecord);
    return NextResponse.json({ success: true, data: formatProfile(demoRecord) });
  } catch (error) {
    console.error('PUT /api/pg-owner-profile error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
