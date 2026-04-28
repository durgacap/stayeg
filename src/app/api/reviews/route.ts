import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

// GET /api/reviews?pgId=xxx — List reviews for a PG
export async function GET(request: NextRequest) {
  try {
    const pgId = request.nextUrl.searchParams.get('pgId');
    if (!pgId) {
      return NextResponse.json({ error: 'pgId is required' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('reviews')
      .select(`
        id, pg_id, user_id, rating, cleanliness, safety, value_for_money, amenities, management,
        comment, helpful_count, is_flagged, created_at,
        users:user_id (name, avatar)
      `)
      .eq('pg_id', pgId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('GET /api/reviews error:', error);
      return NextResponse.json({ error: 'Failed to fetch reviews' }, { status: 500 });
    }

    return NextResponse.json(data || []);
  } catch (error) {
    console.error('GET /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// POST /api/reviews — Create a review
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pgId, userId, rating, cleanliness, safety, valueForMoney, amenities, management, comment } = body;

    if (!pgId || !rating || !comment) {
      return NextResponse.json(
        { error: 'pgId, rating, and comment are required' },
        { status: 400 }
      );
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Rating must be 1-5' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        pg_id: pgId,
        user_id: userId || null,
        rating: Math.round(rating),
        cleanliness: Math.round(cleanliness || 3),
        safety: Math.round(safety || 3),
        value_for_money: Math.round(valueForMoney || 3),
        amenities: Math.round(amenities || 3),
        management: Math.round(management || 3),
        comment: comment.trim().slice(0, 2000),
      })
      .select('id, created_at')
      .single();

    if (error) {
      console.error('POST /api/reviews error:', error);
      if (error.code === '23505') {
        return NextResponse.json({ error: 'You have already reviewed this PG' }, { status: 409 });
      }
      return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
    }

    return NextResponse.json({ success: true, review: data }, { status: 201 });
  } catch (error) {
    console.error('POST /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

// PATCH /api/reviews/:id/helpful — Mark review as helpful
export async function PATCH(request: NextRequest) {
  try {
    const urlParts = request.nextUrl.pathname.split('/');
    const reviewId = urlParts[urlParts.length - 1];

    if (!reviewId || reviewId === 'helpful') {
      return NextResponse.json({ error: 'Review ID required' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('reviews')
      .update({ helpful_count: supabase.raw('helpful_count + 1') })
      .eq('id', reviewId)
      .select('id, helpful_count')
      .single();

    if (error) {
      return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }

    return NextResponse.json({ success: true, review: data });
  } catch (error) {
    console.error('PATCH /api/reviews error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
