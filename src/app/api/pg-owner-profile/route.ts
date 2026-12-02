import { prisma as db } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

function formatProfile(row: {
  id: string;
  userId: string;
  ownerType: string;
  yearsOfExperience: number;
  totalPGs: number;
  preferredAreas: string;
  emergencyContact: string;
  emergencyPhone: string;
  idProofType: string;
  idProofNumber: string;
  profileCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    userId: row.userId,
    ownerType: row.ownerType,
    yearsOfExperience: row.yearsOfExperience,
    totalPGs: row.totalPGs,
    preferredAreas: row.preferredAreas,
    emergencyContact: row.emergencyContact,
    emergencyPhone: row.emergencyPhone,
    idProofType: row.idProofType,
    idProofNumber: row.idProofNumber,
    profileCompleted: row.profileCompleted,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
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

    const row = await db.ownerProfile.findUnique({ where: { userId } });
    return NextResponse.json({ success: true, data: row ? formatProfile(row) : null });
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

    const existing = await db.ownerProfile.findUnique({ where: { userId } });
    if (existing) {
      return NextResponse.json(
        { success: false, error: 'Profile already exists. Use PUT to update.' },
        { status: 409 }
      );
    }

    const row = await db.ownerProfile.create({
      data: {
        userId,
        ownerType: body.ownerType || 'INDIVIDUAL',
        yearsOfExperience: Number(body.yearsOfExperience) || 0,
        totalPGs: Number(body.totalPGs) || 0,
        preferredAreas: body.preferredAreas || '',
        emergencyContact: body.emergencyContact || '',
        emergencyPhone: body.emergencyPhone || '',
        idProofType: body.idProofType || 'AADHAAR',
        idProofNumber: body.idProofNumber || '',
        profileCompleted: Boolean(body.profileCompleted),
      },
    });

    return NextResponse.json({ success: true, data: formatProfile(row) }, { status: 201 });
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

    const fieldMap: Record<string, string | boolean | number> = {};
    const camelFields = [
      'ownerType', 'yearsOfExperience', 'totalPGs', 'preferredAreas',
      'emergencyContact', 'emergencyPhone', 'idProofType', 'idProofNumber',
      'profileCompleted',
    ] as const;

    for (const camel of camelFields) {
      if (body[camel] !== undefined) fieldMap[camel] = body[camel];
    }

    if (Object.keys(fieldMap).length === 0) {
      return NextResponse.json(
        { success: false, error: 'No fields to update' },
        { status: 400 }
      );
    }

    // Upsert: create the profile on first save
    const row = await db.ownerProfile.upsert({
      where: { userId },
      update: fieldMap,
      create: { userId, ...fieldMap },
    });

    return NextResponse.json({ success: true, data: formatProfile(row) });
  } catch (error) {
    console.error('PUT /api/pg-owner-profile error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
