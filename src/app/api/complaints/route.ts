import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { notifyUser } from '@/lib/user-notifications';
import { computeSla } from '@/lib/sla';

export async function GET(request: NextRequest) {
  try {
    // Auth guard: verify user session before fetching complaints
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    let userId = searchParams.get('userId');
    const pgId = searchParams.get('pgId');
    const status = searchParams.get('status');

    // TENANT can only view their own complaints
    if (authResult.user.role === 'TENANT') {
      userId = authResult.user.id;
    }

    let query = supabase
      .from('complaints')
      .select('*, pg:pgs(id,name), user:users(id,name,email,phone,avatar)')
      .order('created_at', { ascending: false });

    if (userId) query = query.eq('user_id', userId);
    if (pgId) query = query.eq('pg_id', pgId);
    if (status) query = query.eq('status', status);

    // SECURITY: an OWNER only sees complaints of their OWN PGs (previously any
    // owner could read every PG's complaints); ADMIN sees all.
    if (authResult.user.role === 'OWNER') {
      const { data: ownedPgs } = await supabase
        .from('pgs')
        .select('id')
        .eq('owner_id', authResult.user.id);
      const ownedIds = (ownedPgs || []).map((p: { id: string }) => p.id);
      if (ownedIds.length === 0) return NextResponse.json([]);
      query = query.in('pg_id', ownedIds);
    }

    const { data: complaints, error } = await query;
    if (error) {
      console.error('Error fetching complaints:', error.message);
      return NextResponse.json({ error: 'Failed to fetch complaints' }, { status: 500 });
    }

    // SLA enrichment: every open complaint carries its resolution deadline,
    // breach and escalation state (same math as the dashboard).
    const enriched = (complaints || []).map((c: Record<string, unknown>) => ({
      ...c,
      sla: computeSla({
        createdAt: (c.created_at as string) || '',
        priority: c.priority as string,
        status: c.status as string,
      }),
    }));

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('Error fetching complaints:', error);
    return NextResponse.json({ error: 'Failed to fetch complaints' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    // Auth guard: verify user session before creating complaint
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { userId, pgId, title, description, category, priority } = body;

    // TENANT can only file complaints as themselves
    const complaintUserId = authResult.user.role === 'TENANT' ? authResult.user.id : userId;

    if (!complaintUserId || !pgId || !title || !description) {
      return NextResponse.json({ error: 'Missing required fields (userId, pgId, title, description)' }, { status: 400 });
    }

    const { data: complaint, error } = await supabase
      .from('complaints')
      .insert({
        user_id: complaintUserId,
        pg_id: pgId,
        title,
        description,
        category: category || 'GENERAL',
        priority: priority || 'MEDIUM',
      })
      .select('*, pg:pgs(name)')
      .single();

    if (error) throw error;

    // Notify the PG owner — a complaint is something the owner must react to
    try {
      const { data: pgRow } = await supabase
        .from('pgs')
        .select('id, name, owner_id')
        .eq('id', pgId)
        .single();
      const owner = pgRow as { owner_id?: string; name?: string } | null;
      if (owner?.owner_id) {
        await notifyUser(
          String(owner.owner_id),
          `New complaint — ${String(title).slice(0, 60)}`,
          `${authResult.user.name || 'A tenant'} reported "${String(description).slice(0, 80)}" at ${owner.name || 'your PG'}.`,
          'WARNING',
          { kind: 'complaint-filed', pgId, complaintId: (complaint as { id?: string }).id }
        );
      }
    } catch { /* notifications must never block filing */ }

    return NextResponse.json(complaint, { status: 201 });
  } catch (error) {
    console.error('Error creating complaint:', error);
    return NextResponse.json({ error: 'Failed to create complaint' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Auth guard: only OWNER and ADMIN can update (resolve) complaints
    const authResult = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, status, assignedTo, resolution } = body;
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    // SECURITY FIX (v2.1): resolve complaint → pg and enforce ownership —
    // previously any OWNER could resolve complaints of any PG.
    const { data: complaintRow } = await supabase
      .from('complaints')
      .select('id,pg_id')
      .eq('id', id)
      .limit(1);
    if (!complaintRow?.[0]) {
      return NextResponse.json({ error: 'Complaint not found' }, { status: 404 });
    }
    const deny = await assertPgOwnership(request, complaintRow[0].pg_id);
    if (deny) return deny;

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (assignedTo !== undefined) updateData.assigned_to = assignedTo;
    if (resolution !== undefined) updateData.resolution = resolution;

    const { data: complaint, error } = await supabase
      .from('complaints')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(complaint);
  } catch (error) {
    console.error('Error updating complaint:', error);
    return NextResponse.json({ error: 'Failed to update complaint' }, { status: 500 });
  }
}
