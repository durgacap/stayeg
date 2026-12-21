import { prisma as db } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireAdminSecret } from '@/lib/api-auth';

function formatSetup(row: {
  id: string;
  userId: string;
  ownerType: string;
  businessName: string;
  businessAddress: string;
  businessCity: string;
  gstNumber: string | null;
  panNumber: string | null;
  yearsOfExperience: number;
  totalPGs: number;
  preferredAreas: string;
  pgDescription: string | null;
  amenities: string;
  emergencyContact: string;
  emergencyPhone: string;
  idProofType: string;
  idProofNumber: string;
  status: string;
  adminNotes: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    userId: row.userId,
    ownerType: row.ownerType,
    businessName: row.businessName,
    businessAddress: row.businessAddress,
    businessCity: row.businessCity,
    gstNumber: row.gstNumber,
    panNumber: row.panNumber,
    yearsOfExperience: row.yearsOfExperience,
    totalPGs: row.totalPGs,
    preferredAreas: row.preferredAreas,
    pgDescription: row.pgDescription,
    amenities: row.amenities,
    emergencyContact: row.emergencyContact,
    emergencyPhone: row.emergencyPhone,
    idProofType: row.idProofType,
    idProofNumber: row.idProofNumber,
    status: row.status,
    adminNotes: row.adminNotes,
    submittedAt: row.submittedAt,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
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
      const adminError = await requireAdminSecret(request);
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

      const row = await db.pgSetup.findUnique({ where: { userId } });
      return NextResponse.json({ success: true, data: row ? formatSetup(row) : null });
    }

    // ── Admin: list all setups ──
    if (all === 'true') {
      if (!isAdmin) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: admin access required' },
          { status: 403 }
        );
      }

      const rows = await db.pgSetup.findMany({
        where: status ? { status } : undefined,
        orderBy: { submittedAt: 'desc' },
      });
      return NextResponse.json({ success: true, data: rows.map(formatSetup) });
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

    if (Number(body.yearsOfExperience) <= 0) {
      return NextResponse.json({ success: false, error: 'Years of experience must be > 0' }, { status: 400 });
    }

    const data = {
      ownerType: body.ownerType || 'INDIVIDUAL',
      businessName: String(body.businessName),
      businessAddress: String(body.businessAddress),
      businessCity: body.businessCity || 'Bangalore',
      gstNumber: body.gstNumber || null,
      panNumber: body.panNumber || null,
      yearsOfExperience: Number(body.yearsOfExperience) || 0,
      totalPGs: Number(body.totalPGs) || 0,
      preferredAreas: body.preferredAreas || '',
      pgDescription: body.pgDescription || null,
      amenities: Array.isArray(body.amenities) ? body.amenities.join(',') : (body.amenities || ''),
      emergencyContact: String(body.emergencyContact),
      emergencyPhone: String(body.emergencyPhone),
      idProofType: body.idProofType || 'AADHAAR',
      idProofNumber: String(body.idProofNumber),
      status: 'PENDING',
      reviewedAt: new Date(),
      adminNotes: null,
    };

    // Upsert: one active setup per owner — resubmission resets to PENDING
    const row = await db.pgSetup.upsert({
      where: { userId },
      update: { ...data, submittedAt: new Date() },
      create: { ...data, userId },
    });

    return NextResponse.json({ success: true, data: formatSetup(row) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/pg-setup error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
