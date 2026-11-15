/**
 * GET /api/pg-directory/[id]
 *
 * Single unverified directory listing detail + up to 4 similar listings
 * in the same area. Mapped to the same shape as the list endpoint.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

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
  source: 'DIRECTORY';
}

function toListing(r: DirectoryRow): DirectoryListing {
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
    verificationRequested: r.directory_status === 'VERIFY_REQUESTED',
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
      .select('*')
      .eq('id', id)
      .limit(1);

    if (error) throw new Error(`Directory detail failed: ${error.message}`);
    const row = (data as DirectoryRow[] | null)?.[0];
    if (!row) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });

    // Similar listings in the same area (best rated, excluding this one)
    let similar: DirectoryListing[] = [];
    if (row.area) {
      const { data: simRows, error: simErr } = await supabase
        .from('pg_directory_imports')
        .select('id,pg_name,area,address,category,phone,rating_numeric,reviews_numeric,maps_link,directory_status')
        .eq('area', row.area)
        .eq('is_pg_candidate', true)
        .neq('id', id)
        .order('rating_numeric', { ascending: false, nullsFirst: false })
        .limit(4);

      if (!simErr && simRows) {
        similar = (simRows as DirectoryRow[]).map(toListing);
      }
    }

    return NextResponse.json({
      listing: {
        ...toListing(row),
        website: row.website || null,
        ratingRaw: row.rating_raw || null,
        reviewsRaw: row.reviews_raw || null,
        importBatch: row.import_batch || null,
        createdAt: row.created_at,
      },
      similar,
    });
  } catch (error) {
    console.error('GET /api/pg-directory/[id] error:', error);
    return NextResponse.json({ error: 'Failed to load listing' }, { status: 500 });
  }
}
