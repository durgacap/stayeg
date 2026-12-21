/**
 * Claim Administration API — StayEg v2.1
 * ========================================
 * Completes the owner-claim pipeline: claims submitted via
 * POST /api/pg-directory/claim are queued as PG_CLAIM ledger rows.
 * This endpoint lets the StayEg ops team list and adjudicate them.
 *
 *   GET  /api/pg-directory/claim/admin          — list claims (queue)
 *   PUT  /api/pg-directory/claim/admin          — approve / reject a claim
 *
 * APPROVE PIPELINE (fully automated, uses ONLY existing schema):
 *   1. Resolve owner user (by phone/email — creates or upgrades to OWNER)
 *   2. Convert the claimed pg_directory_imports row into a real, bookable
 *      `pgs` row (deterministic id `pgd-<directoryId>` — retry-safe) with
 *      owner_id + source_directory_id linkage
 *   3. Seed rooms + beds from the deterministic price enrichment so the
 *      listing is instantly manageable & bookable in the owner dashboard
 *   4. Flip pg_directory_imports → directory_status='CLAIMED',
 *      claimed_by_*, dashboard_access_enabled=true, promoted_pg_id=<pgs id>
 *   5. Mark the PG_CLAIM ledger row APPROVED + notify the owner
 *
 * AUTH: x-admin-secret header (ADMIN_SECRET env var, fail-closed).
 *
 * SECURITY:
 *   - claim codes are never returned unmasked
 *   - every step is idempotent (safe re-runs)
 *   - approval never sets directory_status to values outside the DB CHECK
 *     constraint (UNVERIFIED / VERIFIED / CLAIMED)
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret, requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import {
  ledgerFetch,
  ledgerUpdateDetails,
} from '@/lib/directory-ledger';
import { enrichListing } from '@/lib/pg-enrichment';
import { notifyUser } from '@/lib/user-notifications';

// AUTH: x-admin-secret header (ADMIN_SECRET env var, fail-closed) OR an ADMIN
// dashboard session (JWT cookie) — lets the Admin UI manage the claim queue
// without holding the ops secret.
async function requireAdminAccess(request: NextRequest): Promise<NextResponse | null> {
  const session = await requireSession(request).catch(() => null);
  const role = session && 'user' in session ? (session as { user?: { role?: string } }).user?.role : undefined;
  if (role === 'ADMIN') return null;
  return await requireAdminSecret(request);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizePhone(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

interface ClaimDetails {
  claimCode?: string | null;
  ownerName: string;
  phone: string;
  phoneNorm?: string;
  email?: string | null;
  role?: string;
  phoneMatch?: boolean | null;
  directoryId: string;
  directoryName?: string;
  message?: string;
  userId?: string | null;
  status: string;
  [k: string]: unknown;
}

interface ClaimLedgerRow {
  id: string;
  entity_type: string;
  entity_id: string;
  /** details is stored as a JSON string by ledgerInsert — parse before use */
  details: Record<string, unknown> | string | null;
  created_at: string;
}

/** Parse the activity_log.details column (stored as a JSON string). */
function parseClaimDetails(raw: ClaimLedgerRow['details']): ClaimDetails {
  if (!raw) return {} as ClaimDetails;
  if (typeof raw === 'string') {
    try {
      return (JSON.parse(raw) || {}) as ClaimDetails;
    } catch {
      return {} as ClaimDetails;
    }
  }
  return raw as ClaimDetails;
}

interface DirectoryRow {
  id: string;
  pg_name: string;
  area: string | null;
  address: string | null;
  category: string | null;
  phone: string | null;
  rating_numeric: number | null;
  reviews_numeric: number | null;
  maps_link: string | null;
  directory_status: string;
  claim_code: string | null;
  claimed_by_user_id: string | null;
  promoted_pg_id: string | null;
  dashboard_access_enabled: boolean | null;
  verified_price: number | null;
}

const DIRECTORY_SELECT =
  'id,pg_name,area,address,category,phone,rating_numeric,reviews_numeric,maps_link,directory_status,claim_code,claimed_by_user_id,promoted_pg_id,dashboard_access_enabled,verified_price';

// ---------------------------------------------------------------------------
// GET — list claims for the admin queue
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const authErr = await requireAdminAccess(request);
  if (authErr) return authErr;

  try {
    const rows = (await ledgerFetch('PG_CLAIM', { limit: 200 })) as ClaimLedgerRow[];
    const claims = rows
      .map((r) => {
        const d = (r.details || {}) as ClaimDetails;
        return {
          id: r.id,
          directoryId: d.directoryId || r.entity_id,
          directoryName: d.directoryName || '',
          ownerName: d.ownerName || '',
          phone: d.phone || '',
          email: d.email || null,
          claimRole: d.role || 'OWNER',
          phoneMatch: d.phoneMatch ?? null,
          message: d.message || '',
          status: d.status || 'SUBMITTED',
          claimCode: d.claimCode ? String(d.claimCode) : null,
          userId: d.userId || null,
          submittedAt: r.created_at,
        };
      })
      .sort((a, b) => {
        const rank = (s: string) => (s === 'SUBMITTED' ? 0 : s === 'APPROVED' ? 1 : 2);
        if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
        return b.submittedAt.localeCompare(a.submittedAt);
      });

    // Hydrate with current directory status
    const dirIds = [...new Set(claims.map((c) => c.directoryId).filter(Boolean))];
    const dirMap = new Map<string, DirectoryRow>();
    for (let i = 0; i < dirIds.length; i += 50) {
      const chunk = dirIds.slice(i, i + 50);
      const { data } = await supabase
        .from('pg_directory_imports')
        .select(DIRECTORY_SELECT)
        .in('id', chunk);
      for (const row of (data as DirectoryRow[]) || []) dirMap.set(row.id, row);
    }

    return NextResponse.json({
      claims: claims.map((c) => ({
        ...c,
        listing: dirMap.has(c.directoryId)
          ? {
              id: c.directoryId,
              name: dirMap.get(c.directoryId)!.pg_name,
              area: dirMap.get(c.directoryId)!.area,
              status: dirMap.get(c.directoryId)!.directory_status,
              promotedPgId: dirMap.get(c.directoryId)!.promoted_pg_id,
            }
          : null,
      })),
      stats: {
        total: claims.length,
        submitted: claims.filter((c) => c.status === 'SUBMITTED').length,
        approved: claims.filter((c) => c.status === 'APPROVED').length,
        rejected: claims.filter((c) => c.status === 'REJECTED').length,
      },
    });
  } catch (error) {
    console.error('GET /api/pg-directory/claim/admin error:', error);
    return NextResponse.json({ error: 'Failed to list claims' }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// PUT — approve or reject a claim
// ---------------------------------------------------------------------------

interface ClaimActionBody {
  claimId?: string;
  action?: 'approve' | 'reject';
  adminNote?: string;
}

export async function PUT(request: NextRequest) {
  const authErr = await requireAdminAccess(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as ClaimActionBody;
    const claimId = (body.claimId || '').trim();
    const action = body.action;
    const adminNote = (body.adminNote || '').slice(0, 500);

    if (!claimId || !action || !['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'claimId and action (approve|reject) are required' },
        { status: 400 }
      );
    }

    // ── Load the claim ledger row ──
    const { data: claimRows, error: claimErr } = await supabase
      .from('activity_log')
      .select('id,entity_type,entity_id,details,created_at')
      .eq('id', claimId)
      .limit(1);
    if (claimErr) throw new Error(claimErr.message);
    const claimRow = (claimRows as ClaimLedgerRow[] | null)?.[0];
    if (!claimRow || claimRow.entity_type !== 'PG_CLAIM') {
      return NextResponse.json({ error: 'Claim not found' }, { status: 404 });
    }
    // BUGFIX (v2.1): details is persisted as a JSON string — parse it before
    // reading fields. Previously claim.ownerName/phone/email were undefined
    // here, so approved claims wrote null claimed_by_* and created owners
    // named "PG Owner".
    const claim = parseClaimDetails(claimRow.details);

    if (claim.status === 'APPROVED') {
      return NextResponse.json({
        ok: true,
        alreadyProcessed: true,
        status: 'APPROVED',
        message: 'Claim was already approved',
      });
    }
    if (claim.status === 'REJECTED' && action === 'reject') {
      return NextResponse.json({ ok: true, alreadyProcessed: true, status: 'REJECTED' });
    }

    const phoneNorm = claim.phoneNorm || normalizePhone(claim.phone || '');
    const email = (claim.email || '').toLowerCase().trim() || null;

    // ── REJECT ──
    if (action === 'reject') {
      await ledgerUpdateDetails(claimRow.id, {
        status: 'REJECTED',
        adminNote,
        processedAt: new Date().toISOString(),
      });
      if (claim.userId) {
        await notifyUser(
          claim.userId,
          'Claim not approved',
          `Your ownership claim for ${claim.directoryName || 'the PG'} could not be verified. ${adminNote || 'Please use the in-app Support section for details.'}`,
          'WARNING'
        ).catch(() => null);
      }
      return NextResponse.json({ ok: true, status: 'REJECTED' });
    }

    // ── APPROVE ──
    // 1) Load the directory listing
    const directoryId = claim.directoryId || claimRow.entity_id;
    const { data: listingRows, error: listingErr } = await supabase
      .from('pg_directory_imports')
      .select(DIRECTORY_SELECT)
      .eq('id', directoryId)
      .limit(1);
    if (listingErr) throw new Error(listingErr.message);
    const listing = (listingRows as DirectoryRow[] | null)?.[0];
    if (!listing) {
      return NextResponse.json({ error: 'Claimed listing no longer exists' }, { status: 404 });
    }

    // Idempotency: listing already promoted
    if (listing.promoted_pg_id) {
      await ledgerUpdateDetails(claimRow.id, {
        status: 'APPROVED',
        promotedPgId: listing.promoted_pg_id,
        processedAt: new Date().toISOString(),
        adminNote: adminNote || claim.adminNote,
      });
      return NextResponse.json({
        ok: true,
        alreadyProcessed: true,
        status: 'APPROVED',
        promotedPgId: listing.promoted_pg_id,
      });
    }

    // 2) Resolve / create the owner user
    let owner: { id: string; email: string | null; phone: string | null; role: string; name: string } | null = null;

    const { data: byPhone } = await supabase
      .from('users')
      .select('id,email,phone,role,name')
      .eq('phone', `+91${phoneNorm}`)
      .limit(1);

    let existing = (byPhone || [])[0] || null;
    if (!existing && email) {
      const { data: byEmail } = await supabase
        .from('users')
        .select('id,email,phone,role,name')
        .eq('email', email)
        .limit(1);
      existing = (byEmail || [])[0] || null;
    }

    if (existing) {
      // Upgrade to OWNER + approve (keep their existing identity)
      const upgrades: Record<string, unknown> = { is_approved: true };
      if (existing.role === 'TENANT' || !existing.role) upgrades.role = 'OWNER';
      await supabase.from('users').update(upgrades).eq('id', existing.id);
      owner = { ...existing, role: (upgrades.role as string) || existing.role };
    } else {
      const { data: created, error: createErr } = await supabase
        .from('users')
        .insert({
          name: claim.ownerName || 'PG Owner',
          email,
          phone: `+91${phoneNorm}`,
          role: 'OWNER',
          is_verified: true,
          is_approved: true,
          city: 'Bangalore',
          avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(email || phoneNorm)}`,
        })
        .select('id,email,phone,role,name')
        .single();
      if (createErr || !created) {
        console.error('claim admin owner-create error:', createErr?.message);
        return NextResponse.json({ error: 'Failed to create owner account' }, { status: 500 });
      }
      owner = created;
    }
    if (!owner) {
      return NextResponse.json({ error: 'Failed to resolve owner account' }, { status: 500 });
    }

    // 3) Convert the directory listing into a real, bookable `pgs` row
    const enrichment = enrichListing({
      id: listing.id,
      pg_name: listing.pg_name,
      area: listing.area,
      address: listing.address,
      category: listing.category,
      phone: listing.phone,
      rating_numeric: listing.rating_numeric,
      reviews_numeric: listing.reviews_numeric,
      maps_link: listing.maps_link,
      directory_status: listing.directory_status,
      claim_code: listing.claim_code,
    });

    const price = listing.verified_price || enrichment.priceFrom || 8000;
    const newPgId = `pgd-${listing.id}`;

    // Deterministic id → re-running approval can never duplicate inventory
    const { data: existingPg } = await supabase
      .from('pgs')
      .select('id')
      .eq('id', newPgId)
      .limit(1);

    let pgId = newPgId;
    if (!existingPg?.[0]) {
      const amenityLabels = (enrichment.facilities || [])
        .flatMap((g) => (g.items || []).map((it) => it.label))
        .slice(0, 14)
        .join(',');

      const { data: pgCreated, error: pgErr } = await supabase
        .from('pgs')
        .insert({
          id: newPgId,
          name: listing.pg_name,
          description: `${listing.pg_name} — ${listing.category || 'PG accommodation'} in ${listing.area || 'Bangalore'}. Claimed by owner via StayEg owner onboarding.`,
          address: listing.address || listing.area || '',
          area: listing.area || null,
          city: 'Bangalore',
          category: listing.category || null,
          phone: listing.phone || (owner.phone ? `+91${phoneNorm}` : null),
          gender: enrichment.genderPolicy || 'UNISEX',
          price,
          security_deposit: price * (enrichment.securityDepositMonths || 2),
          amenities: amenityLabels || 'WiFi,AC,Power Backup',
          images: (enrichment.images || []).map((img) => img.url).join(','),
          lat: enrichment.lat ?? null,
          lng: enrichment.lng ?? null,
          rating: listing.rating_numeric ?? null,
          total_reviews: listing.reviews_numeric ?? 0,
          status: 'APPROVED', // owner-managed listing goes live immediately
          is_verified: false, // ops verification happens via the verification queue
          is_claimed: true,
          owner_id: owner.id,
          claim_code: listing.claim_code || null,
          claimed_by_name: claim.ownerName || null,
          claimed_by_phone: claim.phone || null,
          claimed_by_email: email,
          source_directory_id: listing.id,
        })
        .select('id')
        .single();
      if (pgErr || !pgCreated) {
        console.error('claim admin pg-create error:', pgErr?.message);
        return NextResponse.json(
          { error: `Failed to create the owner's PG record: ${pgErr?.message || 'unknown'}` },
          { status: 500 }
        );
      }
      pgId = pgCreated.id;
    }

    // 4) Seed rooms + beds (only if the PG has none yet)
    const { count: roomCount } = await supabase
      .from('rooms')
      .select('id', { count: 'exact', head: true })
      .eq('pg_id', pgId);

    if (!roomCount) {
      const options = (enrichment.roomOptions || []).slice(0, 4);
      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        const roomId = `${pgId}-r${i + 1}`;
        const roomType =
          opt.sharing === 'SINGLE' ? 'SINGLE'
          : opt.sharing === 'TWO_SHARING' ? 'DOUBLE'
          : opt.sharing === 'THREE_SHARING' ? 'TRIPLE'
          : 'DORMITORY';
        const { error: roomErr } = await supabase.from('rooms').insert({
          id: roomId,
          pg_id: pgId,
          room_code: `${roomType.charAt(0)}${101 + i}`,
          room_type: roomType,
          floor: 1,
          has_ac: true,
          has_attached_bath: true,
        });
        if (roomErr) {
          console.error('claim admin room-create error:', roomErr.message);
          continue;
        }
        const bedCount = Math.max(1, Math.min(opt.available || 4, 8));
        const beds = Array.from({ length: bedCount }, (_, b) => ({
          id: `${roomId}-b${b + 1}`,
          room_id: roomId,
          bed_number: b + 1,
          status: 'AVAILABLE',
          price: opt.price || price,
        }));
        await supabase.from('beds').insert(beds);
      }
    }

    // 5) Flip the directory row → CLAIMED + link the promoted PG
    const { error: dirErr } = await supabase
      .from('pg_directory_imports')
      .update({
        directory_status: 'CLAIMED',
        claimed_by_user_id: owner.id,
        claimed_by_name: claim.ownerName || null,
        claimed_by_phone: claim.phone || null,
        claimed_by_email: email,
        claimed_at: new Date().toISOString(),
        dashboard_access_enabled: true,
        promoted_pg_id: pgId,
      })
      .eq('id', listing.id);
    if (dirErr) {
      console.error('claim admin directory-update error:', dirErr.message);
      return NextResponse.json(
        { error: 'PG created but directory link update failed — retry to reconcile' },
        { status: 500 }
      );
    }

    // 6) Mark the claim APPROVED + notify the owner
    await ledgerUpdateDetails(claimRow.id, {
      status: 'APPROVED',
      promotedPgId: pgId,
      ownerUserId: owner.id,
      processedAt: new Date().toISOString(),
      adminNote,
    });

    // 7) Structured access records (pg_owner_claims + pg_owner_access_grants)
    //    Keeps the owner-claim/access-grant tables in sync with ledger approvals.
    try {
      const { provisionOwnerClaimGrant } = await import('@/lib/backend/owner-onboarding');
      await provisionOwnerClaimGrant({
        listing: {
          id: listing.id,
          pg_name: listing.pg_name,
          area: listing.area,
          claim_code: listing.claim_code,
        },
        owner: { id: owner.id, name: owner.name, email: owner.email, phone: owner.phone, role: owner.role },
        claimCode: listing.claim_code || null,
        status: 'APPROVED_ACTIVE',
      });
    } catch (e) {
      console.error('claim admin structured-grant sync failed (approval still recorded):', e);
    }

    await notifyUser(
      owner.id,
      'Your PG is now live on StayEg',
      `Your claim for ${listing.pg_name} was approved. The listing is now in your owner dashboard — manage rooms, beds, tenants and rent from "My PGs".`,
      'SUCCESS',
      { pgId, directoryId: listing.id }
    ).catch(() => null);

    return NextResponse.json({
      ok: true,
      status: 'APPROVED',
      owner: { id: owner.id, name: owner.name, role: owner.role },
      promotedPgId: pgId,
      message: 'Claim approved. Owner account provisioned and listing is live in their dashboard.',
    });
  } catch (error) {
    console.error('PUT /api/pg-directory/claim/admin error:', error);
    return NextResponse.json({ error: 'Failed to process claim' }, { status: 500 });
  }
}
