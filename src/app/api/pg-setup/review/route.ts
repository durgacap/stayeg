import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret } from '@/lib/api-auth';

// GET /api/pg-setup/review?all=true&status=PENDING — Admin list all pending setups
export async function GET(request: NextRequest) {
  try {
    const authError = requireAdminSecret(request);
    if (authError) return authError;

    const { searchParams } = request.nextUrl;
    const status = searchParams.get('status');

    try {
      let query = supabase.from('pg_setups').select('*').order('submitted_at', { ascending: false });
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (!error && data) {
        return NextResponse.json({ success: true, data });
      }
      console.warn('GET /api/pg-setup/review supabase error:', error?.message);
    } catch {
      // fall through
    }

    // Demo fallback — return empty
    return NextResponse.json({ success: true, data: [] });
  } catch (error) {
    console.error('GET /api/pg-setup/review error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// PUT /api/pg-setup/review — Admin: approve or reject a PG setup
// Body: { id, status: 'APPROVED' | 'REJECTED', adminNotes?: string }
export async function PUT(request: NextRequest) {
  try {
    const authError = requireAdminSecret(request);
    if (authError) return authError;

    const body = await request.json();
    const { id, status: newStatus, adminNotes } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Setup ID is required' }, { status: 400 });
    }
    if (!['APPROVED', 'REJECTED'].includes(newStatus)) {
      return NextResponse.json({ success: false, error: 'Status must be APPROVED or REJECTED' }, { status: 400 });
    }

    const updateData = {
      status: newStatus,
      adminNotes: adminNotes || null,
      reviewedAt: new Date(),
    };

    // Try Supabase
    try {
      const supabaseUpdate = {
        status: newStatus,
        admin_notes: adminNotes || null,
        reviewed_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('pg_setups')
        .update(supabaseUpdate)
        .eq('id', id)
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ success: true, data });
      }
      console.warn('PUT /api/pg-setup/review supabase error:', error?.message);
    } catch {
      // fall through
    }

    return NextResponse.json({ success: false, error: 'Setup not found' }, { status: 404 });
  } catch (error) {
    console.error('PUT /api/pg-setup/review error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
