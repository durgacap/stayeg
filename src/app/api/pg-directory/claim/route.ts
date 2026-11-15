/**
 * POST /api/pg-directory/claim — PG owner claims their directory listing
 *
 * Flow: PG owners receive a unique StayEg owner code (claim_code, e.g.
 * "STG-XXXXXXXXXXXX") for each of their properties. Entering that code here
 * submits an ownership claim — the StayEg operations team manually verifies
 * the owner, after which the listing becomes VERIFIED/CLAIMED and the owner
 * gets dashboard access.
 *
 * Stored in activity_log ledger (entity_type=PG_CLAIM) and also creates a
 * row via the existing verification-request flow.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';
import { ledgerInsert } from '@/lib/directory-ledger';
import { createVerificationRequest } from '@/lib/verification-requests';

interface ClaimBody {
  directoryId?: string;
  claimCode?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  message?: string;
}

function maskCode(code: string): string {
  if (code.length <= 6) return code;
  return `${code.slice(0, 4)}${'•'.repeat(Math.max(0, code.length - 7))}${code.slice(-3)}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ClaimBody;
    const claimCode = (body.claimCode || '').trim().toUpperCase();
    const directoryId = (body.directoryId || '').trim();
    const ownerName = (body.ownerName || '').trim().slice(0, 100);
    const phone = (body.phone || '').trim().slice(0, 20);
    const email = (body.email || '').trim().slice(0, 120).toLowerCase();

    if (!claimCode && !directoryId) {
      return NextResponse.json({ error: 'Enter your StayEg owner code or select a listing' }, { status: 400 });
    }
    if (!ownerName || !phone) {
      return NextResponse.json({ error: 'Owner name and phone are required' }, { status: 400 });
    }

    // Resolve the listing — by claim code (primary) or id
    let listing: { id: string; pg_name: string; area: string; directory_status: string; claim_code: string | null } | null = null;
    if (claimCode) {
      const { data } = await supabase
        .from('pg_directory_imports')
        .select('id,pg_name,area,directory_status,claim_code')
        .eq('claim_code', claimCode)
        .limit(1);
      listing = (data as typeof listing extends never ? never : NonNullable<typeof listing>[] | null)?.[0] || null;
      if (!listing) {
        return NextResponse.json({ error: 'Owner code not found. Check the code and try again.' }, { status: 404 });
      }
    } else {
      const { data } = await supabase
        .from('pg_directory_imports')
        .select('id,pg_name,area,directory_status,claim_code')
        .eq('id', directoryId)
        .limit(1);
      listing = (data as NonNullable<typeof listing>[] | null)?.[0] || null;
      if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    // Optional viewer context
    let userId: string | null = null;
    const auth = await requireSession(request).catch(() => ({ user: null }) as never);
    const user = (auth as { user?: { id: string } | null }).user || null;
    if (user?.id) userId = user.id;

    // Duplicate-claim guard (same code already claimed with same phone)
    const dup = await ledgerInsert('PG_CLAIM', listing.id, {
      claimCode: listing.claim_code || claimCode,
      ownerName,
      phone,
      email,
      message: (body.message || '').slice(0, 500),
      userId,
      status: 'SUBMITTED',
    });
    if (!dup) return NextResponse.json({ error: 'Failed to submit claim' }, { status: 500 });

    // Route through the existing verification-request flow (flags listing as VERIFY_REQUESTED)
    try {
      await createVerificationRequest({
        requesterName: ownerName,
        phone,
        email,
        pgName: listing.pg_name,
        pgDirectoryId: listing.id,
        city: 'Bangalore',
        message: `OWNER CLAIM via code ${maskCode(listing.claim_code || claimCode)}. ${body.message || ''}`.slice(0, 500),
      });
    } catch (e) {
      console.error('claim → verification-request bridge failed (claim still recorded):', e);
    }

    return NextResponse.json({
      ok: true,
      claimId: dup.id,
      listing: { id: listing.id, name: listing.pg_name, area: listing.area, status: listing.directory_status },
      message: 'Claim submitted. StayEg will verify your ownership and contact you within 2–3 working days.',
    });
  } catch (error) {
    console.error('POST /api/pg-directory/claim error:', error);
    return NextResponse.json({ error: 'Failed to submit claim' }, { status: 500 });
  }
}
