/**
 * POST /api/pg-directory/claim   — PG owner claims (takes control of) their listing
 * GET  /api/pg-directory/claim   — owner lookup: find their listing by name / area / phone
 *
 * Product flow (StayEg owner onboarding):
 *   1. Owner opens "Take Control of this PG" from any listing page, the footer,
 *      or the dedicated owner-claim view.
 *   2. They locate their PG via search (name / area / their own phone) —
 *      or fast-track by entering the unique StayEg owner code (STG-…) if they
 *      received one via onboarding SMS/letter.
 *   3. They submit a simple claim form (name + phone, email optional).
 *   4. The StayEg operations team manually verifies ownership (phone on the
 *      listing is auto-matched when available) and flips the listing to
 *      VERIFIED / grants dashboard access.
 *
 * SECURITY:
 *   - claim_code is the ownership proof. It is NEVER returned by any public
 *     response — only accepted as input.
 *   - Duplicate pending claims (same listing + same phone) are rejected.
 *   - Search responses expose only public directory fields (name / area / status).
 *
 * Claims are stored in the activity_log ledger (entity_type = PG_CLAIM) and
 * additionally routed through the verification-request flow which flags the
 * directory row as VERIFY_REQUESTED.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';
import { ledgerFetch, ledgerInsert } from '@/lib/directory-ledger';
import { createVerificationRequest } from '@/lib/verification-requests';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizePhone(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

function maskCode(code: string): string {
  if (code.length <= 6) return code;
  return `${code.slice(0, 4)}${'•'.repeat(Math.max(0, code.length - 7))}${code.slice(-3)}`;
}

interface ListingRow {
  id: string;
  pg_name: string;
  area: string | null;
  address: string | null;
  phone: string | null;
  directory_status: string;
  claim_code: string | null;
}

const LISTING_SELECT = 'id,pg_name,area,address,phone,directory_status,claim_code';

// ---------------------------------------------------------------------------
// GET — owner lookup: find their listing (public fields only, no codes/phones)
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  try {
    const sp = new URL(request.url).searchParams;
    const q = (sp.get('q') || '').trim().slice(0, 80);
    const id = (sp.get('id') || '').trim();

    if (id) {
      const { data, error } = await supabase
        .from('pg_directory_imports')
        .select(LISTING_SELECT)
        .eq('id', id)
        .limit(1);
      if (error) throw new Error(error.message);
      const row = (data as ListingRow[] | null)?.[0];
      if (!row) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
      return NextResponse.json({
        listings: [{ id: row.id, name: row.pg_name, area: row.area || '', address: row.address || '', directoryStatus: row.directory_status }],
      });
    }

    if (!q) {
      return NextResponse.json({ error: 'Enter a PG name, area, or phone number to search' }, { status: 400 });
    }

    const digits = q.replace(/\D/g, '');
    const isPhoneQuery = digits.length >= 10;

    let query = supabase
      .from('pg_directory_imports')
      .select(LISTING_SELECT)
      .eq('is_pg_candidate', true)
      .limit(8);

    if (isPhoneQuery) {
      // Owners usually search with the phone number listed on their PG
      const last10 = digits.slice(-10);
      const { data: byPhone, error: phoneErr } = await query.or(`phone.ilike.%${last10}%`);
      if (!phoneErr && byPhone && (byPhone as ListingRow[]).length > 0) {
        return NextResponse.json({
          listings: (byPhone as ListingRow[]).map((r) => ({
            id: r.id, name: r.pg_name, area: r.area || '', address: r.address || '', directoryStatus: r.directory_status,
          })),
        });
      }
    }

    const safe = q.replace(/[%_\\,()]/g, ' ').trim();
    if (!safe) return NextResponse.json({ listings: [] });

    const { data, error } = await query.or(`pg_name.ilike.%${safe}%,area.ilike.%${safe}%,address.ilike.%${safe}%`);
    if (error) throw new Error(error.message);

    const rows = (data as ListingRow[]) ?? [];
    return NextResponse.json({
      listings: rows.map((r) => ({
        id: r.id, name: r.pg_name, area: r.area || '', address: r.address || '', directoryStatus: r.directory_status,
      })),
    });
  } catch (error) {
    console.error('GET /api/pg-directory/claim error:', error);
    return NextResponse.json({ error: 'Failed to search listings' }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// POST — submit an ownership claim
// ---------------------------------------------------------------------------

interface ClaimBody {
  directoryId?: string;
  claimCode?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  role?: string;
  message?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ClaimBody;
    const claimCode = (body.claimCode || '').trim().toUpperCase();
    const directoryId = (body.directoryId || '').trim();
    const ownerName = (body.ownerName || '').trim().slice(0, 100);
    const phone = (body.phone || '').trim().slice(0, 20);
    const email = (body.email || '').trim().slice(0, 120).toLowerCase();
    const role = ['OWNER', 'MANAGER', 'RELATIVE', 'BROKER'].includes(body.role || '') ? body.role! : 'OWNER';

    if (!ownerName || ownerName.length < 2) {
      return NextResponse.json({ error: 'Please enter your full name' }, { status: 400 });
    }
    const phoneNorm = normalizePhone(phone);
    if (phoneNorm.length !== 10) {
      return NextResponse.json({ error: 'Please enter a valid 10-digit mobile number' }, { status: 400 });
    }
    if (!claimCode && !directoryId) {
      return NextResponse.json({ error: 'Tell us which PG is yours — search for it or enter your owner code' }, { status: 400 });
    }

    // Resolve the listing — by claim code (fast-track) or by directory id
    let listing: ListingRow | null = null;
    if (claimCode) {
      const { data, error } = await supabase
        .from('pg_directory_imports')
        .select(LISTING_SELECT)
        .eq('claim_code', claimCode)
        .limit(1);
      if (error) throw new Error(error.message);
      listing = (data as ListingRow[] | null)?.[0] || null;
      if (!listing) {
        return NextResponse.json({ error: 'Owner code not found. Double-check the code (format STG-XXXXXXXXXXXX) or search for your PG by name instead.' }, { status: 404 });
      }
    } else {
      const { data, error } = await supabase
        .from('pg_directory_imports')
        .select(LISTING_SELECT)
        .eq('id', directoryId)
        .limit(1);
      if (error) throw new Error(error.message);
      listing = (data as ListingRow[] | null)?.[0] || null;
      if (!listing) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    // Duplicate-pending-claim guard: same listing + same phone already SUBMITTED
    const existingClaims = await ledgerFetch('PG_CLAIM', { entityId: listing.id, limit: 200 });
    const hasPending = existingClaims.some((c) => {
      const details = c.details as { phone?: string; status?: string };
      return (
        details.status === 'SUBMITTED' &&
        normalizePhone(String(details.phone || '')) === phoneNorm
      );
    });
    if (hasPending) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        message: 'We already have your claim for this PG. Our team is verifying it — you will hear from us within 2–3 working days.',
      });
    }

    // Auto phone-match against the phone published on the listing (ops signal)
    const listingPhoneNorm = normalizePhone(listing.phone || '');
    const phoneMatch = listingPhoneNorm.length === 10 ? listingPhoneNorm === phoneNorm : null;

    // Optional viewer context
    let userId: string | null = null;
    const auth = await requireSession(request).catch(() => ({ user: null }) as never);
    const user = (auth as { user?: { id: string } | null }).user || null;
    if (user?.id) userId = user.id;

    const inserted = await ledgerInsert('PG_CLAIM', listing.id, {
      claimCode: listing.claim_code ? maskCode(listing.claim_code) : claimCode ? maskCode(claimCode) : null,
      ownerName,
      phone,
      phoneNorm,
      email: email || null,
      role,
      phoneMatch,
      directoryId: listing.id,
      directoryName: listing.pg_name,
      message: (body.message || '').slice(0, 500),
      userId,
      status: 'SUBMITTED',
    });
    if (!inserted) return NextResponse.json({ error: 'Failed to submit claim. Please try again.' }, { status: 500 });

    // Route through the existing verification-request flow (flags listing as VERIFY_REQUESTED)
    try {
      await createVerificationRequest({
        requesterName: ownerName,
        phone,
        email: email || null,
        pgName: listing.pg_name,
        pgDirectoryId: listing.id,
        city: listing.area || null,
        message: `OWNER CLAIM (${role}) via ${claimCode ? `code ${maskCode(claimCode)}` : 'listing page'}${phoneMatch === true ? ' — phone matched listing' : phoneMatch === false ? ' — phone did NOT match listing' : ''}. ${(body.message || '').slice(0, 300)}`,
      });
    } catch (e) {
      console.error('claim → verification-request bridge failed (claim still recorded):', e);
    }

    return NextResponse.json({
      ok: true,
      claimId: inserted.id,
      listing: { id: listing.id, name: listing.pg_name, area: listing.area, status: listing.directory_status },
      message: 'Claim submitted. The StayEg team will verify your ownership and contact you within 2–3 working days.',
    });
  } catch (error) {
    console.error('POST /api/pg-directory/claim error:', error);
    return NextResponse.json({ error: 'Failed to submit claim' }, { status: 500 });
  }
}
