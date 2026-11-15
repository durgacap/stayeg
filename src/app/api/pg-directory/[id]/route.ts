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
import { supabase } from '@/lib/supabase';
import { enrichListing, type DirectoryBase } from '@/lib/pg-enrichment';
import { fetchDirectoryReviews, countInterests, ledgerFetch, fetchListingsWithPendingClaims } from '@/lib/directory-ledger';
import { requireSession } from '@/lib/api-auth';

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
  source: 'DIRECTORY';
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) return NextResponse.json({ error: 'Listing id is required' }, { status: 400 });

    const { data, error } = await supabase
      .from('pg_directory_imports')
      .select('id,pg_name,area,address,category,phone,website,rating_raw,rating_numeric,reviews_raw,reviews_numeric,maps_link,directory_status,claim_code,import_batch,created_at')
      .eq('id', id)
      .limit(1);

    if (error) throw new Error(`Directory detail failed: ${error.message}`);
    const row = (data as DirectoryRow[] | null)?.[0];
    if (!row) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });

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
