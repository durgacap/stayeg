import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { hqInsert, hqList, hqUpdate } from '@/lib/hq-ledger';

/**
 * /api/hq/tickets — HQ support desk over the REAL tenant complaints.
 *
 * GET  → every complaint across all PGs (tenant + PG joined) merged with the
 *        HQ overlay (assignee / internal note) stored as HQ_TICKET_META rows.
 * PUT  { complaintId, status?, priority?, assignee?, note? }
 *        → updates the complaints row (status/priority) and upserts the HQ
 *          overlay. Access: ADMIN + STAFF.
 */

async function _GETHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const { data: complaints, error } = await supabase
      .from('complaints')
      .select('*, pg:pgs(id,name), user:users(id,name,email,phone)')
      .order('created_at', { ascending: false })
      .limit(300);

    if (error) {
      console.error('GET /api/hq/tickets complaints error:', error.message);
      return NextResponse.json({ success: false, error: 'Failed to load tickets' }, { status: 500 });
    }

    // HQ overlays keyed by complaint id
    const metas = await hqList('HQ_TICKET_META', { limit: 500 });
    const metaByTicket = new Map(metas.map((m) => [m.entityId, m.fields]));

    const tickets = (complaints || []).map((c: Record<string, unknown>) => {
      const meta = metaByTicket.get(String(c.id)) || {};
      return {
        ...c,
        pgName: (c.pg as { name?: string } | null)?.name || '—',
        tenantName: (c.user as { name?: string } | null)?.name || '—',
        tenantPhone: (c.user as { phone?: string } | null)?.phone || '',
        assignee: String(meta.assignee || ''),
        hqNote: String(meta.hqNote || ''),
        updatedAt: String(meta.updatedAt || ''),
      };
    });

    const open = tickets.filter((t: { status?: string }) => t.status === 'OPEN').length;
    const inProgress = tickets.filter((t: { status?: string }) => t.status === 'IN_PROGRESS').length;
    const resolved = tickets.filter((t: { status?: string }) => t.status === 'RESOLVED').length;
    const unassigned = tickets.filter((t: { status?: string; assignee?: string }) => t.status !== 'RESOLVED' && !t.assignee).length;

    return NextResponse.json({
      success: true,
      data: { tickets, stats: { total: tickets.length, open, inProgress, resolved, unassigned } },
    });
  } catch (error) {
    console.error('GET /api/hq/tickets error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load tickets' }, { status: 500 });
  }
}

async function _PUTHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const body = await request.json().catch(() => ({}));
    const { complaintId, status, priority, assignee, note } = (body || {}) as Record<string, string>;
    if (!complaintId) {
      return NextResponse.json({ success: false, error: 'complaintId is required' }, { status: 400 });
    }

    const { data: row } = await supabase
      .from('complaints')
      .select('id')
      .eq('id', String(complaintId))
      .single();
    if (!row) {
      return NextResponse.json({ success: false, error: 'Ticket not found' }, { status: 404 });
    }

    // Update the real complaint row (status / priority)
    const complaintUpdate: Record<string, unknown> = {};
    if (status) complaintUpdate.status = String(status);
    if (priority) complaintUpdate.priority = String(priority);
    if (Object.keys(complaintUpdate).length > 0) {
      const { error: updErr } = await supabase
        .from('complaints')
        .update(complaintUpdate)
        .eq('id', String(complaintId));
      if (updErr) {
        console.error('HQ ticket complaint update error:', updErr.message);
        return NextResponse.json({ success: false, error: 'Could not update the ticket' }, { status: 500 });
      }
    }

    // Upsert the HQ overlay (assignee / internal note)
    if (assignee !== undefined || note !== undefined) {
      const metas = await hqList('HQ_TICKET_META', { limit: 500 });
      const existing = metas.find((m) => m.entityId === String(complaintId));
      const patch: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
        updatedBy: auth.user.id,
        updatedByName: String(auth.user.name || ''),
      };
      if (assignee !== undefined) patch.assignee = String(assignee);
      if (note !== undefined) patch.hqNote = String(note);

      if (existing) {
        await hqUpdate(existing.rowId, patch);
      } else {
        await hqInsert(
          'HQ_TICKET_META',
          String(complaintId),
          { id: auth.user.id, name: auth.user.name },
          { ...patch, assignee: String(assignee || ''), hqNote: String(note || '') }
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PUT /api/hq/tickets error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update ticket' }, { status: 500 });
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function PUT(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PUTHandler(request));
}
