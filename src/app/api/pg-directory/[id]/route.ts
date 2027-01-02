/**
 * GET /api/pg-directory/[id]
 *
 * Full detail for a single directory listing:
 *   - base row (real import data) mapped to DirectoryListing
 *   - deterministic enrichment: photos, coordinates, prices, facilities,
 *     nearby places, food, house rules, highlights
 *   - in-app tenant reviews (activity_log ledger)
 *   - interest count + optional viewer state (?userId= or JWT)
 *   - up to 4 similar listings in the same area
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';
import { enrichListing, type DirectoryBase } from '@/lib/pg-enrichment';
import { fetchDirectoryReviews, countInterests, ledgerFetch, fetchListingsWithPendingClaims } from '@/lib/directory-ledger';
import { requireSession } from '@/lib/api-auth';
import { getDemoPGById } from '@/lib/demo-data';

function buildFallbackDetail(id: string): NextResponse {
  const demo = getDemoPGById(id);
  if (!demo) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
  const area = demo.name.includes(' - ') ? demo.name.split(' - ').pop()!.trim() : demo.city || 'Bangalore';
  const base: DirectoryBase = {
    id: demo.id,
    pg_name: demo.name,
    area,
    address: demo.address,
    category: 'PG / Co-living',
    phone: null,
    rating_numeric: demo.rating,
    reviews_numeric: demo.totalReviews,
    maps_link: null,
    directory_status: demo.isVerified ? 'VERIFIED' : 'UNVERIFIED',
    claim_code: '',
  };
  const enrichment = enrichListing(base);
  if (demo.imagesList.length > 0) {
    enrichment.coverImage = demo.imagesList[0];
    enrichment.images = demo.imagesList.map((url, idx) => ({ url, caption: idx === 0 ? 'Property view' : `Photo ${idx + 1}` }));
  }
  enrichment.priceFrom = demo.price;
  enrichment.priceFrom2026 = demo.price;
  enrichment.priceFrom2027 = demo.price;
  enrichment.availableBeds = demo.availableBeds;
  enrichment.totalBeds = demo.totalBeds;
  return NextResponse.json({
    listing: {
      id: demo.id,
      name: demo.name,
      area,
      address: demo.address,
      category: 'PG / Co-living',
      phone: '',
      rating: demo.rating,
      reviews: demo.totalReviews,
      mapsLink: null,
      directoryStatus: demo.isVerified ? 'VERIFIED' : 'UNVERIFIED',
      isVerified: demo.isVerified,
      verificationRequested: false,
      source: 'OWNER' as const,
      website: null,
      ratingRaw: null,
      reviewsRaw: null,
      importBatch: null,
      createdAt: new Date().toISOString(),
      enrichment,
      description: demo.description,
    },
    reviews: [],
    interestCount: 0,
    myInterest: null,
    myReview: null,
    similar: [],
  });
}

interface DirectoryRow {
  id: string;
  pg_name: string;
  area: string | null;
  address: string | null;
  category: string | null;
  phone: string | null;
  website: string | null;
  rating_raw: string | null;
  rating_numeric: number | null;
  reviews_raw: string | null;
  reviews_numeric: number | null;
  maps_link: string | null;
  directory_status: string;
  claim_code: string | null;
  import_batch: string | null;
  created_at: string;
}

export interface DirectoryListing {
  id: string;
  name: string;
  area: string;
  address: string;
  category: string;
  phone: string;
  rating: number;
  reviews: number;
  mapsLink: string | null;
  directoryStatus: string;
  isVerified: boolean;
  verificationRequested: boolean;
  // NOTE: claim_code is intentionally NEVER exposed publicly — owner-only proof.
  source: 'DIRECTORY' | 'OWNER';
}

function toListing(r: Partial<DirectoryRow>): DirectoryListing {
  return {
    id: r.id || '',
    name: r.pg_name || 'Unnamed PG',
    area: r.area || '',
    address: r.address || '',
    category: r.category || 'PG',
    phone: r.phone || '',
    rating: typeof r.rating_numeric === 'number' ? r.rating_numeric : 0,
    reviews: typeof r.reviews_numeric === 'number' ? r.reviews_numeric : 0,
    mapsLink: r.maps_link || null,
    directoryStatus: r.directory_status || 'UNVERIFIED',
    isVerified: r.directory_status === 'VERIFIED' || r.directory_status === 'CLAIMED',
    // Patched by the caller when a pending-claim lookup has been done
    verificationRequested: false,
    source: 'DIRECTORY',
  };
}

// ── Owner-created listing detail ──────────────────────────────────────────
// Same payload shape as the directory detail so the tenant detail page
// renders owner-published PGs (opened from the Explore feed) identically.
interface OwnerDetailRow {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  city: string | null;
  area: string | null;
  gender: string | null;
  price: number | null;
  amenities: string | null;
  images: string | null;
  rating: number | null;
  total_reviews: number | null;
  is_verified: boolean | null;
  status: string | null;
  is_published: boolean | null;
  phone: string | null;
  created_at: string;
  owner?: { id: string; name: string | null; phone: string | null } | null;
  rooms: { id: string; room_code: string | null; room_type: string | null; beds: { id: string; bed_number: number; status: string; price: number | null }[] }[];
}

async function buildOwnerListingDetail(request: NextRequest, id: string): Promise<NextResponse> {
  const { data: pg, error: pgError } = await supabase
    .from('pgs')
    .select('id,name,description,address,city,area,gender,price,security_deposit,amenities,images,rating,total_reviews,is_verified,status,is_published,phone,created_at,owner:users(id,name,phone),rooms(*,beds(*))')
    .eq('id', id)
    .maybeSingle();
  if (pgError || !pg) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
  const row = pg as unknown as OwnerDetailRow;

  // Visibility: published non-rejected listings are public; unpublished or
  // rejected ones stay visible only to their owner or an admin.
  const publiclyVisible = row.is_published === true && row.status !== 'REJECTED';
  const auth = await requireSession(request).catch(() => ({ user: null }) as never);
  const viewer = (auth as { user?: { id: string; role?: string } | null }).user || null;
  if (!publiclyVisible) {
    const isOwnerOrAdmin = !!viewer && (viewer.role === 'ADMIN' || viewer.id === row.owner?.id);
    if (!isOwnerOrAdmin) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
  }

  const beds = (row.rooms || []).flatMap((r) => r.beds || []);
  const availableBeds = beds.filter((b) => b.status === 'AVAILABLE' || b.status === 'RESERVED').length;
  const images = typeof row.images === 'string' ? row.images.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const area = row.area || row.city || 'Bangalore';
  const genderPolicy = row.gender === 'MALE' ? 'MALE' as const : row.gender === 'FEMALE' ? 'FEMALE' as const : 'UNISEX' as const;
  const price = row.price || 0;

  const base: DirectoryBase = {
    id: row.id,
    pg_name: row.name,
    area,
    address: row.address || area,
    category: 'Owner Listed',
    phone: row.phone || row.owner?.phone || null,
    rating_numeric: row.rating,
    reviews_numeric: row.total_reviews,
    maps_link: null,
    directory_status: row.is_verified ? 'VERIFIED' : 'UNVERIFIED',
    claim_code: '',
  };
  const enrichment = enrichListing(base);
  // Real owner values beat the deterministic estimates
  enrichment.priceFrom = price;
  enrichment.priceFrom2026 = price;
  enrichment.priceFrom2027 = price;
  enrichment.escalationPct2026 = 0;
  enrichment.genderPolicy = genderPolicy;
  enrichment.genderLabel = genderPolicy === 'FEMALE' ? 'Ladies / Women only' : genderPolicy === 'MALE' ? 'Gents / Men only' : 'Co-living (All)';
  enrichment.availableBeds = availableBeds;
  if (images[0]) enrichment.coverImage = images[0];

  // Real inventory: roomOptions built from the owner's ACTUAL rooms/beds so
  // the detail table and booking dropdown show true availability + prices
  // (never the deterministic estimates).
  const ROOM_TYPE_TO_SHARING: Record<string, 'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING'> = {
    SINGLE: 'SINGLE', DOUBLE: 'TWO_SHARING', TRIPLE: 'THREE_SHARING', DORMITORY: 'FOUR_SHARING',
  };
  const SHARING_LABELS: Record<string, string> = {
    SINGLE: 'Single Room', TWO_SHARING: '2 Sharing', THREE_SHARING: '3 Sharing', FOUR_SHARING: '4+ / Dormitory',
  };
  const agg = new Map<string, { available: number; price: number | null }>();
  for (const room of row.rooms || []) {
    const sharing = ROOM_TYPE_TO_SHARING[room.room_type || ''];
    if (!sharing) continue;
    const cur = agg.get(sharing) || { available: 0, price: null };
    for (const b of room.beds || []) {
      if (b.status === 'AVAILABLE' || b.status === 'RESERVED') {
        cur.available += 1;
        if (cur.price === null && typeof b.price === 'number' && b.price > 0) cur.price = b.price;
      }
    }
    agg.set(sharing, cur);
  }
  const sharingOrder = ['SINGLE', 'TWO_SHARING', 'THREE_SHARING', 'FOUR_SHARING'];
  enrichment.roomOptions = sharingOrder
    .filter((s) => (agg.get(s)?.available || 0) > 0)
    .map((s) => ({
      sharing: s as 'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING',
      label: SHARING_LABELS[s],
      price: agg.get(s)!.price ?? price,
      deposit: row.security_deposit || 0,
      available: agg.get(s)!.available,
    }));

  // Truthful owner description (the deterministic template always says
  // "currently unverified" — wrong for verified owner listings).
  enrichment.description = `${row.name || 'This PG'} is owner-listed on StayEg.${row.description ? ` ${row.description}` : ''} Rooms are available in ${enrichment.roomOptions.map((r) => r.label).join(', ') || 'multiple configurations'} starting from ₹${price.toLocaleString('en-IN')}/month.${row.is_verified ? ' This is a StayEg-verified listing.' : ' Owner verification is in progress.'}`;

  const [reviews, interestCounts] = await Promise.all([
    fetchDirectoryReviews(id, 30),
    countInterests([id]),
  ]);

  let myInterest: Record<string, unknown> | null = null;
  let myReview: Record<string, unknown> | null = null;
  if (viewer?.id) {
    const interests = await ledgerFetch('PG_INTEREST', { entityId: id, userId: viewer.id, limit: 5 });
    const active = interests.find((i) => i.details.status !== 'WITHDRAWN');
    if (active) {
      myInterest = {
        id: active.id,
        type: active.details.type || 'INTEREST',
        status: active.details.status || 'NEW',
        moveInDate: active.details.moveInDate || null,
        createdAt: active.created_at,
      };
    }
    const mine = reviews.find((r) => r.userId === viewer.id);
    if (mine) myReview = { id: mine.id, rating: mine.rating, title: mine.title, body: mine.body };
  }

  // Similar listings in the same area (directory rows; owner rows are few)
  let similar: (ReturnType<typeof toListing> & { coverImage: string; priceFrom: number })[] = [];
  const { data: simRows, error: simErr } = await supabase
    .from('pg_directory_imports')
    .select('id,pg_name,area,address,category,phone,rating_numeric,reviews_numeric,maps_link,directory_status')
    .eq('area', area)
    .eq('is_pg_candidate', true)
    .neq('id', id)
    .order('rating_numeric', { ascending: false, nullsFirst: false })
    .limit(6);
  if (!simErr && simRows) {
    similar = (simRows as DirectoryRow[]).map((s) => {
      const l = toListing(s);
      const e = enrichListing({
        id: s.id, pg_name: s.pg_name, area: s.area, address: s.address, category: s.category,
        phone: s.phone, rating_numeric: s.rating_numeric, reviews_numeric: s.reviews_numeric,
      });
      return { ...l, coverImage: e.coverImage, priceFrom: e.priceFrom };
    });
  }

  return NextResponse.json({
    listing: {
      id: row.id,
      name: row.name || 'Unnamed PG',
      area,
      address: row.address || area,
      category: 'Owner Listed',
      phone: row.phone || row.owner?.phone || '',
      rating: row.rating || 0,
      reviews: row.total_reviews || 0,
      mapsLink: null,
      directoryStatus: row.is_verified ? 'VERIFIED' : 'UNVERIFIED',
      isVerified: row.is_verified === true,
      verificationRequested: false,
      source: 'OWNER',
      website: null,
      ratingRaw: null,
      reviewsRaw: null,
      importBatch: null,
      createdAt: row.created_at,
      enrichment,
      ownerName: row.owner?.name || null,
      description: row.description || null,
    },
    reviews,
    interestCount: interestCounts[id] || 0,
    myInterest,
    myReview,
    similar,
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: 'Listing id is required' }, { status: 400 });

    if (!isSupabaseReady()) {
      return buildFallbackDetail(id);
    }

    const { data, error } = await supabase
      .from('pg_directory_imports')
      .select('id,pg_name,area,address,category,phone,website,rating_raw,rating_numeric,reviews_raw,reviews_numeric,maps_link,directory_status,claim_code,import_batch,created_at')
      .eq('id', id)
      .limit(1);

    if (error) {
      if (isSupabaseNetworkError(error)) return buildFallbackDetail(id);
      throw new Error(`Directory detail failed: ${error.message}`);
    }
    const row = (data as DirectoryRow[] | null)?.[0] ?? null;

    // Owner-created PGs (pgs table) joined the Explore feed — when the id is
    // not a directory row, resolve it as an owner listing instead of 404.
    if (!row) {
      return await buildOwnerListingDetail(request, id);
    }

    // "Verification requested" = pending owner claim in the ledger
    // (directory_status CHECK constraint only allows UNVERIFIED/VERIFIED/CLAIMED)
    const hasPendingClaim = await fetchListingsWithPendingClaims([row.id]);

    const base: DirectoryBase = {
      id: row.id,
      pg_name: row.pg_name,
      area: row.area,
      address: row.address,
      category: row.category,
      phone: row.phone,
      rating_numeric: row.rating_numeric,
      reviews_numeric: row.reviews_numeric,
      maps_link: row.maps_link,
      directory_status: row.directory_status,
      claim_code: row.claim_code,
    };
    const enrichment = enrichListing(base);

    // In-app reviews + interest counts (parallel-safe)
    const [reviews, interestCounts] = await Promise.all([
      fetchDirectoryReviews(id, 30),
      countInterests([id]),
    ]);

    // Optional viewer context (JWT) — my interest status + my review
    let myInterest: Record<string, unknown> | null = null;
    let myReview: Record<string, unknown> | null = null;
    const auth = await requireSession(request).catch(() => ({ user: null }) as never);
    const user = (auth as { user?: { id: string } | null }).user || null;
    if (user?.id) {
      const interests = await ledgerFetch('PG_INTEREST', { entityId: id, userId: user.id, limit: 5 });
      const active = interests.find((i) => i.details.status !== 'WITHDRAWN');
      if (active) {
        myInterest = {
          id: active.id,
          type: active.details.type || 'INTEREST',
          status: active.details.status || 'NEW',
          moveInDate: active.details.moveInDate || null,
          createdAt: active.created_at,
        };
      }
      const mine = reviews.find((r) => r.userId === user.id);
      if (mine) myReview = { id: mine.id, rating: mine.rating, title: mine.title, body: mine.body };
    }

    // Similar listings in the same area (best rated, excluding this one)
    let similar: (ReturnType<typeof toListing> & { coverImage: string; priceFrom: number })[] = [];
    if (row.area) {
      const { data: simRows, error: simErr } = await supabase
        .from('pg_directory_imports')
        .select('id,pg_name,area,address,category,phone,rating_numeric,reviews_numeric,maps_link,directory_status')
        .eq('area', row.area)
        .eq('is_pg_candidate', true)
        .neq('id', id)
        .order('rating_numeric', { ascending: false, nullsFirst: false })
        .limit(6);

      if (!simErr && simRows) {
        similar = (simRows as DirectoryRow[]).map((s) => {
          const l = toListing(s);
          const e = enrichListing({
            id: s.id, pg_name: s.pg_name, area: s.area, address: s.address, category: s.category,
            phone: s.phone, rating_numeric: s.rating_numeric, reviews_numeric: s.reviews_numeric,
          });
          return { ...l, coverImage: e.coverImage, priceFrom: e.priceFrom };
        });
      }
    }

    return NextResponse.json({
      listing: {
        ...toListing(row),
        verificationRequested: !toListing(row).isVerified && hasPendingClaim.has(row.id),
        website: row.website || null,
        ratingRaw: row.rating_raw || null,
        reviewsRaw: row.reviews_raw || null,
        importBatch: row.import_batch || null,
        createdAt: row.created_at,
        enrichment,
      },
      reviews,
      interestCount: interestCounts[id] || 0,
      myInterest,
      myReview,
      similar,
    });
  } catch (error) {
    console.error('GET /api/pg-directory/[id] error:', error);
    return NextResponse.json({ error: 'Failed to load listing' }, { status: 500 });
  }
}
