/**
 * /api/admin/leads — the leads the public assistant filled into the database.
 *
 * GET                     → all visitor leads (newest first) + counts
 * PATCH { id, status }    → update a lead's follow-up status
 *                           (NEW | CONTACTED | QUALIFIED | CONVERTED | CLOSED)
 *
 * Auth: admin JWT session ONLY (requireAdminAuth).
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { requireAdminAuth } from '@/lib/admin-access';

const STATUSES = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'CLOSED']);

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const type = new URL(request.url).searchParams.get('type');
    const validType = type && ['TENANT', 'PG_OWNER', 'JOB_SEEKER', 'GENERAL'].includes(type) ? type : null;
    const where = validType ? { type: validType } : {};

    let leads: Array<{
      id: string;
      sessionId?: string | null;
      type: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      city: string | null;
      details: string;
      notes: string;
      status: string;
      createdAt?: unknown;
      updatedAt?: unknown;
    }> = await prisma.visitorLead.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 200,
    }).catch(() => []);

    if (leads.length === 0 && isSupabaseReady()) {
      const { data: guestRows } = await supabase
        .from('guest_visitor_leads')
        .select('*')
        .order('last_active_at', { ascending: false })
        .limit(200);

      const mapped = (guestRows || []).map((g) => ({
        id: String(g.id),
        sessionId: null,
        type: String(g.source_action || '').toUpperCase().includes('OWNER') ? 'PG_OWNER' : 'TENANT',
        name: g.full_name ? String(g.full_name) : null,
        email: g.email ? String(g.email) : null,
        phone: g.phone ? String(g.phone) : null,
        city: g.area_of_interest ? String(g.area_of_interest) : null,
        details: JSON.stringify({ targetPgName: g.target_pg_name || '', sourceAction: g.source_action || '' }),
        notes: g.notes ? String(g.notes) : '',
        status: 'NEW',
        createdAt: g.first_seen_at || null,
        updatedAt: g.last_active_at || g.first_seen_at || null,
      }));
      leads = validType ? mapped.filter((m) => m.type === validType) : mapped;
    }

    const counts = {
      total: leads.length,
      tenants: leads.filter((l) => l.type === 'TENANT').length,
      pgOwners: leads.filter((l) => l.type === 'PG_OWNER').length,
      jobSeekers: leads.filter((l) => l.type === 'JOB_SEEKER').length,
      newOnes: leads.filter((l) => l.status === 'NEW').length,
    };

    return NextResponse.json({ success: true, leads, counts });
  } catch (error) {
    console.error('GET /api/admin/leads error:', error);
    return NextResponse.json({ error: 'Failed to load leads' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const body = await request.json().catch(() => null);
    const id = String(body?.id || '');
    const status = String(body?.status || '');
    if (!id || !STATUSES.has(status)) {
      return NextResponse.json({ error: 'id and a valid status are required' }, { status: 400 });
    }

    const lead = await prisma.visitorLead.update({
      where: { id },
      data: { status },
    });
    return NextResponse.json({ success: true, lead });
  } catch (error) {
    console.error('PATCH /api/admin/leads error:', error);
    return NextResponse.json({ error: 'Failed to update lead' }, { status: 500 });
  }
}
