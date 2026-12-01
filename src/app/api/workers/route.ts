import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can view workers
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const searchParams = request.nextUrl.searchParams;
    const pgId = searchParams.get('pgId');
    const role = searchParams.get('role');

    // Data isolation: OWNERs only see workers of their OWN PGs
    let ownerPgIds: string[] | null = null;
    if (authResult.user.role !== 'ADMIN') {
      const { data: ownedPgs, error: pgErr } = await supabase
        .from('pgs')
        .select('id')
        .eq('owner_id', authResult.user.id);
      if (pgErr) {
        console.error('GET /api/workers owner PG lookup error:', pgErr.message);
        return NextResponse.json({ error: 'Failed to fetch workers' }, { status: 500 });
      }
      ownerPgIds = (ownedPgs || []).map((p: { id: string }) => p.id);
      if (ownerPgIds.length === 0) return NextResponse.json([]);
    }

    let query = supabase
      .from('workers')
      .select('*')
      .order('role', { ascending: true });

    if (pgId) {
      // If a specific PG is requested, verify it belongs to the owner
      if (ownerPgIds && !ownerPgIds.includes(pgId)) {
        return NextResponse.json({ error: 'You do not have access to this PG' }, { status: 403 });
      }
      query = query.eq('pg_id', pgId);
    } else if (ownerPgIds) {
      query = query.in('pg_id', ownerPgIds);
    }
    if (role) query = query.eq('role', role);

    const { data: workers, error } = await query;
    if (error) {
      console.error('GET /api/workers error:', error.message);
      return NextResponse.json({ error: 'Failed to fetch workers' }, { status: 500 });
    }

    return NextResponse.json(workers || []);
  } catch (error) {
    console.error('GET /api/workers error:', error);
    return NextResponse.json({ error: 'Failed to fetch workers' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can create workers
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();

    // SECURITY FIX (v2.1): ownership guard on the worker's PG
    const deny = await assertPgOwnership(request, String(body.pgId || ''));
    if (deny) return deny;

    const { data: worker, error } = await supabase
      .from('workers')
      .insert({
        name: body.name,
        role: body.role,
        phone: body.phone,
        pg_id: body.pgId,
        shift: body.shift,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(worker, { status: 201 });
  } catch (error) {
    console.error('POST /api/workers error:', error);
    return NextResponse.json({ error: 'Failed to create worker' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can update workers
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, ...data } = body;

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.shift !== undefined) updateData.shift = data.shift;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.pgId !== undefined) updateData.pg_id = data.pgId;

    const { data: worker, error } = await supabase
      .from('workers')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(worker);
  } catch (error) {
    console.error('PUT /api/workers error:', error);
    return NextResponse.json({ error: 'Failed to update worker' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can remove workers
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const { error } = await supabase.from('workers').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true, message: 'Worker removed successfully' });
  } catch (error) {
    console.error('DELETE /api/workers error:', error);
    return NextResponse.json({ error: 'Failed to remove worker' }, { status: 500 });
  }
}
