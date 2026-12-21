import { prisma as db } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret } from '@/lib/api-auth';

// GET /api/pg-setup/review?status=PENDING — Admin list all setups
export async function GET(request: NextRequest) {
  try {
    const authError = await requireAdminSecret(request);
    if (authError) return authError;

    const { searchParams } = request.nextUrl;
    const status = searchParams.get('status');

    const rows = await db.pgSetup.findMany({
      where: status ? { status } : undefined,
      orderBy: { submittedAt: 'desc' },
    });
    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error('GET /api/pg-setup/review error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// PUT /api/pg-setup/review — Admin: approve or reject a PG setup
// Body: { id, status: 'APPROVED' | 'REJECTED', adminNotes?: string }
export async function PUT(request: NextRequest) {
  try {
    const authError = await requireAdminSecret(request);
    if (authError) return authError;

    const body = await request.json();
    const { id, status: newStatus, adminNotes } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Setup ID is required' }, { status: 400 });
    }
    if (!['APPROVED', 'REJECTED'].includes(newStatus)) {
      return NextResponse.json({ success: false, error: 'Status must be APPROVED or REJECTED' }, { status: 400 });
    }

    const existing = await db.pgSetup.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Setup not found' }, { status: 404 });
    }

    const row = await db.pgSetup.update({
      where: { id },
      data: {
        status: newStatus,
        adminNotes: adminNotes || null,
        reviewedAt: new Date(),
      },
    });

    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error('PUT /api/pg-setup/review error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
