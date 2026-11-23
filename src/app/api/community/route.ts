/**
 * GET  /api/community  — public community feed (community_posts table)
 * POST /api/community  — create a post (JWT required)
 *
 * Replaces the mock SAMPLE_COMMUNITY_POSTS with the real structured table:
 * residents and guests share PG experiences, ask area questions, and rate
 * their stays. Owner attribution is captured for the 360° journey view.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { recordTelemetry } from '@/lib/backend/activity';

const ALLOWED_CATEGORIES = [
  'PG Experience',
  'Area Guide',
  'Owner Corner',
  'Moving Tips',
  'Ask Residents',
  'Food & Mess',
  'Safety',
];

interface CommunityPostBody {
  title?: string;
  content?: string;
  category?: string;
  pgName?: string;
  areaName?: string;
  experienceRating?: number;
  pgId?: string;
}

export async function GET(request: NextRequest) {
  try {
    const sp = new URL(request.url).searchParams;
    const category = (sp.get('category') || '').trim();
    const area = (sp.get('area') || '').trim();
    const search = (sp.get('q') || '').trim().slice(0, 60);
    const limit = Math.min(parseInt(sp.get('limit') || '50', 10) || 50, 100);

    let query = supabase
      .from('community_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (category && ALLOWED_CATEGORIES.includes(category)) query = query.eq('category', category);
    if (area) query = query.ilike('area_name', `%${area}%`);
    if (search) query = query.or(`title.ilike.%${search}%,content.ilike.%${search}%,pg_name.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const posts = (data || []).map((p: Record<string, unknown>) => ({
      id: p.id,
      author: p.author_name || 'StayEg Resident',
      title: p.title,
      content: p.content,
      category: p.category || 'PG Experience',
      pgName: p.pg_name || '',
      area: p.area_name || 'Bengaluru',
      rating: p.experience_rating ?? 5,
      likes: p.likes ?? 0,
      createdAt: p.created_at,
    }));

    return NextResponse.json({ posts });
  } catch (error) {
    console.error('GET /api/community error:', error);
    return NextResponse.json({ error: 'Failed to load community posts' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; name?: string; email: string; phone?: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await request.json()) as CommunityPostBody;
    const title = (body.title || '').trim().slice(0, 120);
    const content = (body.content || '').trim().slice(0, 2000);
    if (title.length < 5) {
      return NextResponse.json({ error: 'Title must be at least 5 characters' }, { status: 400 });
    }
    if (content.length < 10) {
      return NextResponse.json({ error: 'Post content must be at least 10 characters' }, { status: 400 });
    }
    const category = ALLOWED_CATEGORIES.includes(body.category || '')
      ? body.category!
      : 'PG Experience';
    const rating = Math.max(1, Math.min(parseInt(String(body.experienceRating || 5), 10) || 5, 5));

    const id = `post-${user.id.slice(0, 8)}-${Date.now().toString(36)}`;
    const { data, error } = await supabase
      .from('community_posts')
      .insert({
        id,
        author_name: user.name || 'StayEg Resident',
        title,
        content,
        category,
        pg_name: (body.pgName || '').trim().slice(0, 120) || null,
        area_name: (body.areaName || '').trim().slice(0, 80) || 'Bengaluru',
        experience_rating: rating,
        likes: 1,
        user_id: user.id,
        author_email: user.email || '',
        author_phone: user.phone || '',
        pg_id: (body.pgId || '').trim().slice(0, 80) || null,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);

    // Journey telemetry
    recordTelemetry({
      userId: user.id,
      userName: user.name || null,
      userEmail: user.email || null,
      actionType: 'COMMUNITY_POST',
      screenName: 'COMMUNITY',
      targetPgId: body.pgId || null,
      targetPgName: body.pgName || null,
      details: title,
    });

    return NextResponse.json({ ok: true, post: data }, { status: 201 });
  } catch (error) {
    console.error('POST /api/community error:', error);
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
