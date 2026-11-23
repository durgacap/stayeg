/**
 * StayEg — Owner Onboarding & Access Provisioning (reusable backend service)
 * ===========================================================================
 * This module is the SINGLE source of truth for:
 *   1. Resolving or creating an OWNER account (by phone / email / session user)
 *   2. Writing the structured claim record  → `pg_owner_claims`
 *   3. Writing the access grant             → `pg_owner_access_grants`
 *   4. Promoting a directory listing into a live, bookable `pgs` row
 *      (deterministic id `pgd-<directoryId>`, retry-safe, idempotent)
 *
 * Used by:
 *   - POST /api/pg-directory/claim        (claim_code fast-track = automatic access)
 *   - PUT  /api/pg-directory/claim/admin  (manual ops approval)
 *   - GET  /api/owner/access              (owner dashboard access check)
 *   - any future owner dashboard / mobile app / partner integration
 */

import { supabase } from '@/lib/supabase';
import { enrichListing } from '@/lib/pg-enrichment';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DirectoryListingRow {
  id: string;
  pg_name: string;
  area: string | null;
  address: string | null;
  category?: string | null;
  phone?: string | null;
  rating_numeric?: number | null;
  reviews_numeric?: number | null;
  maps_link?: string | null;
  directory_status: string;
  claim_code?: string | null;
  verified_price?: number | null;
}

export interface OwnerUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
}

export interface ProvisionResult {
  ok: boolean;
  claimId?: string;
  grantId?: string;
  alreadyClaimed?: boolean;
  error?: string;
}

// ---------------------------------------------------------------------------
// 1) Owner account resolution / creation
// ---------------------------------------------------------------------------

/** Normalize an Indian mobile number to its last 10 digits. */
export function normalizeOwnerPhone(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

/**
 * Find an existing user by phone (+91 prefixed) or email, upgrading them to
 * OWNER when appropriate — otherwise create a fresh, approved OWNER account.
 * Mirrors the behaviour of the admin approval flow so both paths converge on
 * the same identity model.
 */
export async function resolveOwnerUser(input: {
  ownerName: string;
  phoneNorm: string;
  email?: string | null;
  sessionUserId?: string | null;
}): Promise<OwnerUser | null> {
  // a) Explicitly authenticated claimant wins
  if (input.sessionUserId) {
    const { data: byId } = await supabase
      .from('users')
      .select('id,email,phone,role,name')
      .eq('id', input.sessionUserId)
      .limit(1);
    const found = (byId || [])[0];
    if (found) {
      const upgrades: Record<string, unknown> = { is_approved: true };
      if (found.role === 'TENANT' || !found.role) upgrades.role = 'OWNER';
      await supabase.from('users').update(upgrades).eq('id', found.id);
      return { ...found, role: (upgrades.role as string) || found.role };
    }
  }

  // b) Existing account by phone
  if (input.phoneNorm) {
    const { data: byPhone } = await supabase
      .from('users')
      .select('id,email,phone,role,name')
      .eq('phone', `+91${input.phoneNorm}`)
      .limit(1);
    const existing = (byPhone || [])[0];
    if (existing) {
      const upgrades: Record<string, unknown> = { is_approved: true };
      if (existing.role === 'TENANT' || !existing.role) upgrades.role = 'OWNER';
      await supabase.from('users').update(upgrades).eq('id', existing.id);
      return { ...existing, role: (upgrades.role as string) || existing.role };
    }
  }

  // c) Existing account by email
  if (input.email) {
    const { data: byEmail } = await supabase
      .from('users')
      .select('id,email,phone,role,name')
      .eq('email', input.email)
      .limit(1);
    const existing = (byEmail || [])[0];
    if (existing) {
      const upgrades: Record<string, unknown> = { is_approved: true };
      if (existing.role === 'TENANT' || !existing.role) upgrades.role = 'OWNER';
      await supabase.from('users').update(upgrades).eq('id', existing.id);
      return { ...existing, role: (upgrades.role as string) || existing.role };
    }
  }

  // d) Create a fresh approved OWNER account (can log in later via phone OTP)
  const seed = input.email || input.phoneNorm || input.ownerName;
  const { data: created, error } = await supabase
    .from('users')
    .insert({
      name: input.ownerName || 'PG Owner',
      email: input.email || null,
      phone: input.phoneNorm ? `+91${input.phoneNorm}` : null,
      role: 'OWNER',
      is_verified: true,
      is_approved: true,
      city: 'Bangalore',
      avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(seed)}`,
    })
    .select('id,email,phone,role,name')
    .single();
  if (error || !created) {
    console.error('resolveOwnerUser create error:', error?.message);
    return null;
  }
  return created as OwnerUser;
}

// ---------------------------------------------------------------------------
// 2) Structured claim + access-grant records (idempotent, deterministic ids)
// ---------------------------------------------------------------------------

/**
 * Write / refresh the structured `pg_owner_claims` row and the granular
 * `pg_owner_access_grants` row for a (owner, listing) pair. Both rows use
 * deterministic ids derived from the directory listing id, so retries and
 * duplicate claims never duplicate data.
 *
 * `status`:
 *   - 'APPROVED_ACTIVE' → claim_code fast-track (automatic dashboard access)
 *   - 'PENDING_REVIEW'  → manual ops verification required
 */
export async function provisionOwnerClaimGrant(input: {
  listing: Pick<DirectoryListingRow, 'id' | 'pg_name' | 'area' | 'claim_code'> & { address?: string | null };
  owner: OwnerUser;
  claimCode?: string | null;
  status?: 'APPROVED_ACTIVE' | 'PENDING_REVIEW';
  phoneMatch?: boolean | null;
}): Promise<ProvisionResult> {
  const { listing, owner } = input;
  const status = input.status || 'PENDING_REVIEW';
  const now = new Date().toISOString();
  const claimId = `claim-${listing.id}`;
  const grantId = `grant-${listing.id}`;

  try {
    // pg_owner_claims — one row per listing (upsert)
    const { error: claimErr } = await supabase.from('pg_owner_claims').upsert(
      {
        id: claimId,
        pg_id: listing.id,
        claim_code: listing.claim_code || input.claimCode || 'SELF-SERVE',
        pg_name: listing.pg_name,
        area: listing.area || 'Bengaluru',
        address: listing.address || '',
        owner_user_id: owner.id,
        owner_name: owner.name || 'PG Property Owner',
        owner_phone: owner.phone || '',
        owner_email: owner.email || '',
        claim_status: status,
        dashboard_access_enabled: status === 'APPROVED_ACTIVE',
        updated_at: now,
      },
      { onConflict: 'id' }
    );
    if (claimErr) {
      console.error('provisionOwnerClaimGrant claim error:', claimErr.message);
      return { ok: false, error: claimErr.message };
    }

    // pg_owner_access_grants — granular permissions (upsert)
    const active = status === 'APPROVED_ACTIVE';
    const { error: grantErr } = await supabase.from('pg_owner_access_grants').upsert(
      {
        id: grantId,
        pg_id: listing.id,
        pg_name: listing.pg_name,
        area: listing.area || 'Bengaluru',
        claim_code: listing.claim_code || input.claimCode || 'SELF-SERVE',
        owner_user_id: owner.id,
        owner_name: owner.name || 'PG Property Owner',
        owner_phone: owner.phone || '',
        owner_email: owner.email || '',
        access_role: 'PRIMARY_OWNER',
        can_manage_listing: active,
        can_manage_rooms_beds: active,
        can_manage_pricing: active,
        can_manage_bookings: active,
        can_manage_complaints: active,
        is_active: active,
        granted_at: now,
      },
      { onConflict: 'id' }
    );
    if (grantErr) {
      console.error('provisionOwnerClaimGrant grant error:', grantErr.message);
      return { ok: false, error: grantErr.message };
    }

    return { ok: true, claimId, grantId, alreadyClaimed: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'unknown provisioning error';
    console.error('provisionOwnerClaimGrant failed:', message);
    return { ok: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// 3) Directory listing → live `pgs` promotion (idempotent)
// ---------------------------------------------------------------------------

/**
 * Promote a `pg_directory_imports` row into a real, bookable `pgs` row with
 * rooms + beds seeded from the deterministic enrichment. Deterministic id
 * (`pgd-<directoryId>`) makes this retry-safe. Also flips the directory row to
 * CLAIMED and links `promoted_pg_id`.
 */
export async function promoteListingToPg(
  listing: DirectoryListingRow,
  owner: OwnerUser,
  claimant?: { name?: string | null; phone?: string | null; email?: string | null }
): Promise<{ ok: boolean; pgId?: string; error?: string }> {
  const enrichment = enrichListing({
    id: listing.id,
    pg_name: listing.pg_name,
    area: listing.area,
    address: listing.address,
    category: listing.category ?? null,
    phone: listing.phone ?? null,
    rating_numeric: listing.rating_numeric ?? null,
    reviews_numeric: listing.reviews_numeric ?? null,
    maps_link: listing.maps_link ?? null,
    directory_status: listing.directory_status,
    claim_code: listing.claim_code ?? null,
  });

  const phoneNorm = normalizeOwnerPhone(claimant?.phone || listing.phone || '');
  const price = listing.verified_price || enrichment.priceFrom || 8000;
  const newPgId = `pgd-${listing.id}`;

  // Deterministic id → re-running can never duplicate inventory
  const { data: existingPg } = await supabase.from('pgs').select('id').eq('id', newPgId).limit(1);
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
        status: 'APPROVED',
        is_verified: false,
        is_claimed: true,
        owner_id: owner.id,
        claim_code: listing.claim_code || null,
        claimed_by_name: claimant?.name || owner.name || null,
        claimed_by_phone: claimant?.phone || (phoneNorm ? `+91${phoneNorm}` : null),
        claimed_by_email: claimant?.email || null,
        source_directory_id: listing.id,
      })
      .select('id')
      .single();
    if (pgErr || !pgCreated) {
      console.error('promoteListingToPg pg-create error:', pgErr?.message);
      return { ok: false, error: pgErr?.message || 'pg create failed' };
    }
    pgId = pgCreated.id;
  }

  // Seed rooms + beds if the PG has none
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
      if (roomErr) continue;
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

  // Flip the directory row → CLAIMED + link
  const { error: dirErr } = await supabase
    .from('pg_directory_imports')
    .update({
      directory_status: 'CLAIMED',
      claimed_by_user_id: owner.id,
      claimed_by_name: claimant?.name || owner.name || null,
      claimed_by_phone: claimant?.phone || (phoneNorm ? `+91${phoneNorm}` : null),
      claimed_by_email: claimant?.email || null,
      claimed_at: new Date().toISOString(),
      dashboard_access_enabled: true,
      promoted_pg_id: pgId,
    })
    .eq('id', listing.id);
  if (dirErr) {
    console.error('promoteListingToPg directory-update error:', dirErr.message);
    return { ok: false, error: dirErr.message };
  }

  return { ok: true, pgId };
}

// ---------------------------------------------------------------------------
// 4) Access check helper (used by owner-facing endpoints)
// ---------------------------------------------------------------------------

/** Does this user hold an active access grant for this directory/pg id? */
export async function hasOwnerAccess(pgId: string, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('pg_owner_access_grants')
    .select('id')
    .eq('pg_id', pgId)
    .eq('owner_user_id', userId)
    .eq('is_active', true)
    .limit(1);
  return !!(data && data.length > 0);
}
