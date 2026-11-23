import { supabase, isSupabaseReady } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireAdminSecret } from '@/lib/api-auth';

// In-memory demo store (fallback when Supabase is unavailable)
const demoPGSetups = new Map<string, Record<string, unknown>>();

function formatSetup(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    ownerType: row.owner_type ?? row.ownerType ?? 'INDIVIDUAL',
    businessName: row.business_name ?? row.businessName ?? '',
    businessAddress: row.business_address ?? row.businessAddress ?? '',
    businessCity: row.business_city ?? row.businessCity ?? 'Bangalore',
    gstNumber: row.gst_number ?? row.gstNumber ?? null,
    panNumber: row.pan_number ?? row.panNumber ?? null,
    yearsOfExperience: Number(row.years_of_experience ?? row.yearsOfExperience) || 0,
    totalPGs: Number(row.total_pgs ?? row.totalPGs) || 0,
    preferredAreas: row.preferred_areas ?? row.preferredAreas ?? '',
    pgDescription: row.pg_description ?? row.pgDescription ?? null,
    amenities: row.amenities ?? '',
    emergencyContact: row.emergency_contact ?? row.emergencyContact ?? '',
    emergencyPhone: row.emergency_phone ?? row.emergencyPhone ?? '',
    idProofType: row.id_proof_type ?? row.idProofType ?? 'AADHAAR',
    idProofNumber: row.id_proof_number ?? row.idProofNumber ?? '',
    status: row.status ?? 'PENDING',
    adminNotes: row.admin_notes ?? row.adminNotes ?? null,
    submittedAt: row.submitted_at ?? row.submittedAt ?? new Date().toISOString(),
    reviewedAt: row.reviewed_at ?? row.reviewedAt ?? null,
    createdAt: row.created_at ?? row.createdAt ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.updatedAt ?? new Date().toISOString(),
  };
}

// GET /api/pg-setup?userId=xxx — Get setup for a specific user
// GET /api/pg-setup?all=true — Admin: get all setups (optionally ?status=PENDING)
// SECURITY: session required. A user may only read their own setup unless
// they are ADMIN; an optional valid x-admin-secret header overrides (same
// pattern as /api/kyc/admin).
export async function GET(request: NextRequest) {
  try {
    // ── Optional admin override via x-admin-secret (fail-closed) ──
    let isAdminRequest = false;
    if (request.headers.get('x-admin-secret')) {
      const adminError = requireAdminSecret(request);
      if (adminError) return adminError;
      isAdminRequest = true;
    }

    // ── Session auth (unless already authorized as admin via secret) ──
    let sessionUserId: string | null = null;
    let sessionIsAdmin = false;
    if (!isAdminRequest) {
      const authResult = await requireSession(request);
      if ('error' in authResult) return authResult.error;
      sessionUserId = authResult.user.id;
      sessionIsAdmin = authResult.user.role === 'ADMIN';
    }
    const isAdmin = isAdminRequest || sessionIsAdmin;

    const { searchParams } = request.nextUrl;
    const userId = searchParams.get('userId');
    const all = searchParams.get('all');
    const status = searchParams.get('status');

    // ── Single user lookup ──
    if (userId) {
      // Ownership: users may only read their own setup (admins may read any)
      if (!isAdmin && sessionUserId !== userId) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: you can only read your own PG setup' },
          { status: 403 }
        );
      }

      try {
        const { data, error } = await supabase
            .from('pg_setups')
            .select('*')
            .eq('user_id', userId)
            .single();

          if (!error && data) {
            return NextResponse.json({ success: true, data: formatSetup(data) });
          }
          if (error && error.code !== 'PGRST116') {
            console.warn('GET /api/pg-setup supabase error:', error.message);
          }
        } catch {
          // fall through to demo
        }

      // Demo fallback
      const demo = demoPGSetups.get(userId) || null;
      return NextResponse.json({ success: true, data: demo ? formatSetup(demo) : null });
    }

    // ── Admin: list all setups ──
    if (all === 'true') {
      if (!isAdmin) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: admin access required' },
          { status: 403 }
        );
      }

      try {
        let query = supabase.from('pg_setups').select('*').order('submitted_at', { ascending: false });
        if (status) query = query.eq('status', status);
        const { data, error } = await query;

        if (!error && data) {
          return NextResponse.json({ success: true, data: data.map(formatSetup) });
        }
        console.warn('GET /api/pg-setup (all) supabase error:', error?.message);
      } catch {
        // fall through to demo
      }

      // Demo fallback
      const allSetups = Array.from(demoPGSetups.values())
        .filter(s => !status || (s as unknown as Record<string, unknown>).status === status)
        .map(formatSetup);
      return NextResponse.json({ success: true, data: allSetups });
    }

    return NextResponse.json({ success: false, error: 'Provide userId or all=true' }, { status: 400 });
  } catch (error) {
    console.error('GET /api/pg-setup error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/pg-setup — Create / submit PG setup for verification
// SECURITY: session required. The submitted userId is forced to the
// authenticated user's id (body-provided userId is ignored unless ADMIN),
// and new submissions are set to status 'PENDING' for admin review —
// never auto-APPROVED.
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;
    const sessionUser = authResult.user;

    const body = await request.json();

    // Force ownership of the submission: only ADMIN may file on behalf of
    // another user; everyone else is pinned to their own id.
    const userId =
      sessionUser.role === 'ADMIN' && body.userId ? String(body.userId) : sessionUser.id;

    const required = ['businessName', 'businessAddress', 'emergencyContact', 'emergencyPhone', 'idProofNumber'];
    for (const field of required) {
      if (!body[field]) {
        return NextResponse.json({ success: false, error: `${field} is required` }, { status: 400 });
      }
    }

    if (body.yearsOfExperience <= 0) {
      return NextResponse.json({ success: false, error: 'Years of experience must be > 0' }, { status: 400 });
    }

    const now = new Date();
    const record = {
      userId,
      ownerType: body.ownerType || 'INDIVIDUAL',
      businessName: body.businessName,
      businessAddress: body.businessAddress,
      businessCity: body.businessCity || 'Bangalore',
      gstNumber: body.gstNumber || null,
      panNumber: body.panNumber || null,
      yearsOfExperience: Number(body.yearsOfExperience) || 0,
      totalPGs: Number(body.totalPGs) || 0,
      preferredAreas: body.preferredAreas || '',
      pgDescription: body.pgDescription || null,
      amenities: Array.isArray(body.amenities) ? body.amenities.join(',') : (body.amenities || ''),
      emergencyContact: body.emergencyContact,
      emergencyPhone: body.emergencyPhone,
      idProofType: body.idProofType || 'AADHAAR',
      idProofNumber: body.idProofNumber,
      status: 'PENDING',
      reviewedAt: now,
    };

    // Try Supabase
    try {
      const supabaseRow = {
        user_id: userId,
        owner_type: record.ownerType,
        business_name: record.businessName,
        business_address: record.businessAddress,
        business_city: record.businessCity,
        gst_number: record.gstNumber,
        pan_number: record.panNumber,
        years_of_experience: record.yearsOfExperience,
        total_pgs: record.totalPGs,
        preferred_areas: record.preferredAreas,
        pg_description: record.pgDescription,
        amenities: record.amenities,
        emergency_contact: record.emergencyContact,
        emergency_phone: record.emergencyPhone,
        id_proof_type: record.idProofType,
        id_proof_number: record.idProofNumber,
        status: 'PENDING',
        reviewed_at: now.toISOString(),
      };

      // Check if exists
      const { data: existing } = await supabase.from('pg_setups').select('id').eq('user_id', userId).single();
      let result;
      if (existing) {
        const { data, error } = await supabase.from('pg_setups').update({
          ...supabaseRow,
          status: 'PENDING',
          submitted_at: new Date().toISOString(),
          reviewed_at: now.toISOString(),
          admin_notes: null,
        }).eq('user_id', userId).select().single();
        if (!error && data) result = data;
      } else {
        const { data, error } = await supabase.from('pg_setups').insert(supabaseRow).select().single();
        if (!error && data) result = data;
      }

      if (result) {
        return NextResponse.json({ success: true, data: formatSetup(result) }, { status: 201 });
      }
    } catch {
      // fall through to demo
    }

    // Demo fallback
    const demoRecord = {
      id: `setup-${Date.now()}`,
      user_id: userId,
      owner_type: record.ownerType,
      business_name: record.businessName,
      business_address: record.businessAddress,
      business_city: record.businessCity,
      gst_number: record.gstNumber,
      pan_number: record.panNumber,
      years_of_experience: record.yearsOfExperience,
      total_pgs: record.totalPGs,
      preferred_areas: record.preferredAreas,
      pg_description: record.pgDescription,
      amenities: record.amenities,
      emergency_contact: record.emergencyContact,
      emergency_phone: record.emergencyPhone,
      id_proof_type: record.idProofType,
      id_proof_number: record.idProofNumber,
      status: 'PENDING',
      submitted_at: now.toISOString(),
      reviewed_at: now.toISOString(),
      admin_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    demoPGSetups.set(userId, demoRecord);
    return NextResponse.json({ success: true, data: formatSetup(demoRecord) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/pg-setup error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
