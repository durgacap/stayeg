/**
 * GET /api/pg-directory
 *
 * Public directory of 2400+ PG listings imported from public Google-Maps
 * style sources (table: pg_directory_imports). These listings are UNVERIFIED
 * — tenants can explore them and contact owners, and PG owners can request
 * official verification via /api/verification-requests.
 *
 * Query params:
 *   q         — free-text search across pg_name / address / area
 *   area      — exact area filter (from facets)
 *   category  — exact category filter (from facets)
 *   minRating — minimum rating (0-5)
 *   gender    — 'MALE' | 'FEMALE' (server-side keyword filter matching the
 *               enrichment derivation; keeps pagination correct)
 *   sortBy    — 'rating' | 'reviews' | 'name' | 'area' (default 'rating')
 *   page      — 1-based page number (default 1)
 *   limit     — page size (default 12, max 48)
 *   facets    — 'true' to include area/category facets (cached 10 min)
 *
 * Response: { listings, total, page, pages, limit, facets? }
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';
import { enrichListingLite } from '@/lib/pg-enrichment';
import { fetchListingsWithPendingClaims } from '@/lib/directory-ledger';
import { getDemoPGs } from '@/lib/demo-data';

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
  is_pg_candidate: boolean;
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
  // NOTE: claim_code is intentionally NEVER exposed publicly — it is the
  // owner's proof-of-ownership and is only accepted as claim input.
  // Enrichment (deterministic, derived from real listing properties)
  coverImage: string;
  priceFrom: number;
  priceFrom2026: number;
  priceFrom2027: number;
  escalationPct2026: number;
  genderPolicy: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel: string;
  availableBeds: number;
  popularity: number;
  categoryLabel: string;
  areaTier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
  source: 'DIRECTORY' | 'OWNER';
}

// In-memory facet cache (avoids scanning 2.4k rows on every request)
let facetCache: { areas: string[]; categories: string[]; total: number; at: number } | null = null;
const FACET_TTL_MS = 10 * 60_000;

interface FacetRow {
  area: string | null;
  category: string | null;
}

// ── Owner-created listings ────────────────────────────────────────────────
// Real owner inventory (pgs table) joins the Explore feed so owner-published
// PGs surface "like real use" next to directory listings. Rows materialized
// FROM the directory (id 'pgd-*') are excluded — their directory card is
// already in the feed. Visibility mirrors public GET /api/pgs: not rejected,
// owner-published, and at least one AVAILABLE bed.
interface OwnerPgRow {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  area?: string | null;
  gender: string | null;
  price: number | null;
  rating: number | null;
  total_reviews: number | null;
  images: string | null;
  is_verified: boolean | null;
  owner?: { name: string | null; phone: string | null } | null;
  rooms: { beds: { status: string }[] }[];
}

function ownerPgToListing(pg: OwnerPgRow): DirectoryListing {
  const beds = (pg.rooms || []).flatMap((r) => r.beds || []);
  const availableBeds = beds.filter((b) => b.status === 'AVAILABLE' || b.status === 'RESERVED').length;
  const images = typeof pg.images === 'string' ? pg.images.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const genderPolicy = pg.gender === 'MALE' ? 'MALE' as const : pg.gender === 'FEMALE' ? 'FEMALE' as const : 'UNISEX' as const;
  const price = pg.price || 0;
  return {
    id: pg.id,
    name: pg.name || 'Unnamed PG',
    area: pg.area || pg.city || 'Bangalore',
    address: pg.address || pg.city || 'Bangalore',
    category: 'Owner Listed',
    phone: pg.owner?.phone || '',
    rating: pg.rating || 0,
    reviews: pg.total_reviews || 0,
    mapsLink: null,
    directoryStatus: pg.is_verified ? 'VERIFIED' : 'UNVERIFIED',
    isVerified: pg.is_verified === true,
    verificationRequested: false,
    coverImage: images[0] || '',
    priceFrom: price,
    priceFrom2026: price,
    priceFrom2027: price,
    escalationPct2026: 0,
    genderPolicy,
    genderLabel: genderPolicy === 'FEMALE' ? 'Ladies / Women only' : genderPolicy === 'MALE' ? 'Gents / Men only' : 'Co-living (All)',
    availableBeds,
    popularity: availableBeds,
    categoryLabel: 'Owner listed on StayEg',
    areaTier: 'STANDARD',
    source: 'OWNER',
  };
}

async function fetchOwnerExploreListings(opts: {
  q: string;
  gender: string;
  minRating: number;
  verifiedOnly: boolean;
}): Promise<DirectoryListing[]> {
  let query = supabase
    .from('pgs')
    .select('id,name,address,city,area,gender,price,rating,total_reviews,images,is_verified,status,owner:users(name,phone),rooms!inner(*,beds!inner(status))')
    .not('id', 'like', 'pgd-%')
    .neq('status', 'REJECTED')
    .eq('is_published', true)
    .eq('rooms.beds.status', 'AVAILABLE')
    .order('created_at', { ascending: false })
    .limit(24);
  const safe = opts.q.replace(/[%_\\,()]/g, ' ').trim();
  if (safe) query = query.or(`name.ilike.%${safe}%,address.ilike.%${safe}%`);
  if (opts.gender === 'MALE' || opts.gender === 'FEMALE') query = query.eq('gender', opts.gender);
  if (opts.minRating > 0) query = query.gte('rating', opts.minRating);
  if (opts.verifiedOnly) query = query.eq('is_verified', true);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data as unknown as OwnerPgRow[]) || []).map(ownerPgToListing);
}

async function getFacets() {
  if (facetCache && Date.now() - facetCache.at < FACET_TTL_MS) return facetCache;

  // PostgREST caps responses at 1000 rows by default — paginate to cover all rows
  const areaSet = new Map<string, number>();
  const catSet = new Map<string, number>();
  const CHUNK = 1000;
  let fetchedTotal = 0;
  for (let from = 0; from < 10000; from += CHUNK) {
    const { data, error } = await supabase
      .from('pg_directory_imports')
      .select('area,category')
      .eq('is_pg_candidate', true)
      .range(from, from + CHUNK - 1);
    if (error) throw new Error(`Facet query failed: ${error.message}`);
    const rows = (data as FacetRow[]) ?? [];
    fetchedTotal += rows.length;
    for (const r of rows) {
      const a = (r.area || '').trim();
      const c = (r.category || '').trim();
      if (a) areaSet.set(a, (areaSet.get(a) || 0) + 1);
      if (c) catSet.set(c, (catSet.get(c) || 0) + 1);
    }
    if (rows.length < CHUNK) break;
  }

  facetCache = {
    areas: Array.from(areaSet.entries()).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([a]) => a),
    categories: Array.from(catSet.entries()).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([c]) => c),
    total: fetchedTotal,
    at: Date.now(),
  };
  return facetCache;
}

function buildFallbackDirectory(opts: {
  q: string;
  area: string;
  category: string;
  minRating: number;
  gender: string;
  verifiedOnly: boolean;
  sortBy: string;
  page: number;
  limit: number;
  wantFacets: boolean;
}) {
  const allDemo = getDemoPGs({
    query: opts.q,
    gender: opts.gender === 'MALE' || opts.gender === 'FEMALE' ? opts.gender : '',
  }).map((pg: Record<string, unknown>) => {
    const address = String(pg.address || '');
    const name = String(pg.name || 'Unnamed PG');
    const areaGuess = name.includes(' - ') ? name.split(' - ').pop()!.trim() : address.split(',').pop()?.trim() || 'Bangalore';
    const images = Array.isArray(pg.images) ? (pg.images as string[]) : [];
    const rooms = Array.isArray(pg.rooms) ? (pg.rooms as { beds?: { status: string }[] }[]) : [];
    const availableBeds = rooms.flatMap((r) => r.beds || []).filter((b) => b.status === 'AVAILABLE').length;
    const price = Number(pg.price || 0);
    const lite = enrichListingLite({
      id: String(pg.id),
      pg_name: name,
      area: areaGuess,
      address,
      category: 'PG / Co-living',
      phone: '',
      rating_numeric: Number(pg.rating || 0),
      reviews_numeric: Number(pg.total_reviews || 0),
    });
    const genderPolicy =
      pg.gender === 'MALE' ? ('MALE' as const) : pg.gender === 'FEMALE' ? ('FEMALE' as const) : ('UNISEX' as const);
    return {
      id: String(pg.id),
      name,
      area: areaGuess,
      address,
      category: 'PG / Co-living',
      phone: '',
      rating: Number(pg.rating || 0),
      reviews: Number(pg.total_reviews || 0),
      mapsLink: null,
      directoryStatus: pg.is_verified ? 'VERIFIED' : 'UNVERIFIED',
      isVerified: pg.is_verified === true,
      verificationRequested: false,
      coverImage: images[0] || lite.coverImage,
      priceFrom: price || lite.priceFrom,
      priceFrom2026: price || lite.priceFrom2026,
      priceFrom2027: price || lite.priceFrom2027,
      escalationPct2026: lite.escalationPct2026,
      genderPolicy,
      genderLabel: genderPolicy === 'FEMALE' ? 'Ladies / Women only' : genderPolicy === 'MALE' ? 'Gents / Men only' : 'Co-living (All)',
      availableBeds: availableBeds || lite.availableBeds,
      popularity: lite.popularity,
      categoryLabel: 'PG / Co-living',
      areaTier: lite.areaTier,
      source: 'OWNER' as const,
    } satisfies DirectoryListing;
  });

  let filtered = allDemo;
  if (opts.area) filtered = filtered.filter((l) => l.area.toLowerCase() === opts.area.toLowerCase());
  if (opts.category) filtered = filtered.filter((l) => l.category.toLowerCase() === opts.category.toLowerCase());
  if (!Number.isNaN(opts.minRating) && opts.minRating > 0) filtered = filtered.filter((l) => l.rating >= opts.minRating);
  if (opts.verifiedOnly) filtered = filtered.filter((l) => l.isVerified);

  if (opts.sortBy === 'reviews') filtered.sort((a, b) => b.reviews - a.reviews);
  else if (opts.sortBy === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name));
  else if (opts.sortBy === 'area') filtered.sort((a, b) => a.area.localeCompare(b.area) || b.rating - a.rating);
  else filtered.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);

  const total = filtered.length;
  const from = (opts.page - 1) * opts.limit;
  const payload: Record<string, unknown> = {
    listings: filtered.slice(from, from + opts.limit),
    total,
    page: opts.page,
    pages: Math.max(1, Math.ceil(total / opts.limit)),
    limit: opts.limit,
  };
  if (opts.wantFacets) {
    payload.facets = {
      areas: Array.from(new Set(allDemo.map((l) => l.area))).sort(),
      categories: ['PG / Co-living'],
      total: allDemo.length,
      at: Date.now(),
    };
  }
  return payload;
}

export async function GET(request: NextRequest) {
  const sp = new URL(request.url).searchParams;
  const q = (sp.get('q') || '').trim().slice(0, 80);
  const area = (sp.get('area') || '').trim();
  const category = (sp.get('category') || '').trim();
  const minRating = parseFloat(sp.get('minRating') || '');
  const gender = (sp.get('gender') || '').trim().toUpperCase();
  const verifiedOnly = sp.get('verifiedOnly') === 'true';
  const sortBy = sp.get('sortBy') || 'rating';
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(sp.get('limit') || '12', 10) || 12));
  const wantFacets = sp.get('facets') === 'true';

  if (!isSupabaseReady()) {
    return NextResponse.json(
      buildFallbackDirectory({ q, area, category, minRating, gender, verifiedOnly, sortBy, page, limit, wantFacets })
    );
  }

  try {

    let query = supabase
      .from('pg_directory_imports')
      .select('id,pg_name,area,address,category,phone,rating_numeric,reviews_numeric,maps_link,directory_status,is_pg_candidate', { count: 'exact' })
      .eq('is_pg_candidate', true);

    if (q) {
      const safe = q.replace(/[%_\\,()]/g, ' ').trim();
      if (safe) {
        query = query.or(`pg_name.ilike.%${safe}%,address.ilike.%${safe}%,area.ilike.%${safe}%`);
      }
    }
    if (area) query = query.eq('area', area);
    if (category) query = query.eq('category', category);
    if (!Number.isNaN(minRating) && minRating > 0) {
      query = query.gte('rating_numeric', minRating);
    }
    // Gender is a DERIVED field (keyword match on name/category, see
    // pg-enrichment.ts). Filtering it server-side keeps pagination totals
    // correct — previously filtering happened client-side AFTER pagination,
    // which made matching PGs "disappear" on some pages.
    // FEMALE: exact keyword set. MALE: deliberately over-inclusive ("men"
    // also matches "women") — the client re-filters with the exact regex,
    // so over-fetching is safe while under-fetching would hide PGs.
    if (gender === 'FEMALE') {
      query = query.or(
        'pg_name.ilike.*ladies*,pg_name.ilike.*women*,pg_name.ilike.*girls*,pg_name.ilike.*female*,pg_name.ilike.*mahila*,category.ilike.*women*,category.ilike.*girls*,category.ilike.*female*'
      );
    } else if (gender === 'MALE') {
      query = query.or(
        'pg_name.ilike.*boys*,pg_name.ilike.*male*,pg_name.ilike.*purush*,pg_name.ilike.*gents*,pg_name.ilike.*men*,category.ilike.*boys*,category.ilike.*male*'
      );
    }
    if (verifiedOnly) {
      query = query.in('directory_status', ['VERIFIED', 'CLAIMED', 'VERIFY_REQUESTED']);
    }

    switch (sortBy) {
      case 'reviews':
        query = query.order('reviews_numeric', { ascending: false, nullsFirst: false });
        break;
      case 'name':
        query = query.order('pg_name', { ascending: true });
        break;
      case 'area':
        query = query.order('area', { ascending: true, nullsFirst: false }).order('rating_numeric', { ascending: false, nullsFirst: false });
        break;
      case 'rating':
      default:
        query = query.order('rating_numeric', { ascending: false, nullsFirst: false }).order('reviews_numeric', { ascending: false, nullsFirst: false });
        break;
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return NextResponse.json(
          buildFallbackDirectory({ q, area, category, minRating, gender, verifiedOnly, sortBy, page, limit, wantFacets })
        );
      }
      throw new Error(`Directory query failed: ${error.message}`);
    }

    const rows = (data as DirectoryRow[]) ?? [];
    const total = count ?? 0;

    // Listings with a pending owner claim show as "verification requested"
    const pendingClaims = await fetchListingsWithPendingClaims(rows.map((r) => r.id));

    const listings: DirectoryListing[] = rows.map((r) => {
      const base: DirectoryRow = {
        id: r.id,
        pg_name: r.pg_name,
        area: r.area,
        address: r.address,
        category: r.category,
        phone: r.phone,
        rating_numeric: r.rating_numeric,
        reviews_numeric: r.reviews_numeric,
        maps_link: r.maps_link,
        directory_status: r.directory_status,
        claim_code: r.claim_code,
        is_pg_candidate: r.is_pg_candidate,
      };
      // claim_code stays server-side only — never serialized to the client
      const lite = enrichListingLite(base);
      return {
        id: r.id,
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
        verificationRequested:
          r.directory_status !== 'VERIFIED' &&
          r.directory_status !== 'CLAIMED' &&
          pendingClaims.has(r.id),
        coverImage: lite.coverImage,
        priceFrom: lite.priceFrom,
        priceFrom2026: lite.priceFrom2026,
        priceFrom2027: lite.priceFrom2027,
        escalationPct2026: lite.escalationPct2026,
        genderPolicy: lite.genderPolicy,
        genderLabel: lite.genderLabel,
        availableBeds: lite.availableBeds,
        popularity: lite.popularity,
        categoryLabel: lite.categoryLabel,
        areaTier: lite.areaTier,
        source: 'DIRECTORY',
      };
    });

    // Merge owner-created published PGs into the feed (non-fatal: a failure
    // in the owner query must never break the 2.4k directory feed).
    let ownerListings: DirectoryListing[] = [];
    try {
      ownerListings = await fetchOwnerExploreListings({
        q,
        gender,
        minRating: Number.isNaN(minRating) ? 0 : minRating,
        verifiedOnly,
      });
    } catch (ownerErr) {
      console.error('Owner listings merge failed (non-fatal):', ownerErr);
    }
    // Owner listings lead page 1 (freshest real inventory first); deeper
    // pages stay pure directory rows. Totals include owner rows so the
    // client's pagination stays consistent.
    const mergedTotal = total + ownerListings.length;
    const mergedListings = page === 1 ? [...ownerListings, ...listings] : listings;

    const payload: Record<string, unknown> = {
      listings: mergedListings,
      total: mergedTotal,
      page,
      pages: Math.max(1, Math.ceil(mergedTotal / limit)),
      limit,
    };

    if (wantFacets) {
      payload.facets = await getFacets();
    }

    return NextResponse.json(payload);
  } catch (error) {
    if (isSupabaseNetworkError(error)) {
      return NextResponse.json(
        buildFallbackDirectory({ q, area, category, minRating, gender, verifiedOnly, sortBy, page, limit, wantFacets })
      );
    }
    console.error('GET /api/pg-directory error:', error);
    return NextResponse.json({ error: 'Failed to load PG directory' }, { status: 500 });
  }
}
