/**
 * POST /api/verification-requests
 *
 * PUBLIC endpoint — PG owners "connect with StayEg" to get their PG verified.
 * Body: { requesterName, phone, email?, pgName, pgDirectoryId?, city?, message? }
 *
 * Stores the request in the verification ledger and flags the directory
 * listing (directory_status = 'VERIFY_REQUESTED') when an id is provided.
 *
 * GET (admin only, header x-admin-secret): list all requests.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createVerificationRequest, listVerificationRequests, VerificationRequestStatus } from '@/lib/verification-requests';
import { requireAdminSecret } from '@/lib/api-auth';

const PHONE_RE = /^\d{10}$/;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));

    const requesterName = String(body.requesterName || '').trim();
    const phoneRaw = String(body.phone || '').replace(/\D/g, '').slice(-10);
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const pgName = String(body.pgName || '').trim();
    const pgDirectoryId = body.pgDirectoryId ? String(body.pgDirectoryId) : null;
    const city = body.city ? String(body.city).trim() : null;
    const message = body.message ? String(body.message).trim().slice(0, 1000) : null;

    if (requesterName.length < 2) {
      return NextResponse.json({ error: 'Please enter your full name' }, { status: 400 });
    }
    if (!PHONE_RE.test(phoneRaw)) {
      return NextResponse.json({ error: 'Enter a valid 10-digit mobile number' }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }
    if (pgName.length < 2) {
      return NextResponse.json({ error: 'Please enter your PG / property name' }, { status: 400 });
    }

    const req = await createVerificationRequest({
      requesterName,
      phone: phoneRaw,
      email: email || null,
      pgName,
      pgDirectoryId,
      city,
      message,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Verification request received. The StayEg team will contact you within 24-48 hours.',
        request: req,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/verification-requests error:', error);
    return NextResponse.json({ error: 'Could not submit your request. Please try again.' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const denied = await requireAdminSecret(request);
  if (denied) return denied;

  try {
    const status = new URL(request.url).searchParams.get('status') as VerificationRequestStatus | null;
    const requests = await listVerificationRequests(status || undefined);
    return NextResponse.json({ requests, total: requests.length });
  } catch (error) {
    console.error('GET /api/verification-requests error:', error);
    return NextResponse.json({ error: 'Failed to list verification requests' }, { status: 500 });
  }
}
