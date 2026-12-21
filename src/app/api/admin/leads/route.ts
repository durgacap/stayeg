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
import { requireAdminAuth } from '@/lib/admin-access';

const STATUSES = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'CLOSED']);

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const type = new URL(request.url).searchParams.get('type');
    const where = type && ['TENANT', 'PG_OWNER', 'JOB_SEEKER', 'GENERAL'].includes(type)
      ? { type }
      : {};

    const leads = await prisma.visitorLead.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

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
