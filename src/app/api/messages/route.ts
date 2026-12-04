// ================================================================
// MESSAGES API — Message history listing (message_logs table)
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { requireSession, requireSessionWithRole } from '@/lib/api-auth';

const VALID_CHANNELS = ['WHATSAPP', 'IN_APP'] as const;
const VALID_STATUSES = ['SENT', 'DELIVERED', 'FAILED', 'READ'] as const;

// GET: List message logs for a sender (owner-self or admin only)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    if (!isSupabaseReady()) {
      return NextResponse.json({ success: false, error: 'Database not configured' }, { status: 503 });
    }

    const { searchParams } = new URL(request.url);
    const senderId = searchParams.get('senderId');
    const channel = searchParams.get('channel');
    const status = searchParams.get('status');

    if (!senderId) {
      return NextResponse.json(
        { success: false, error: 'senderId query parameter is required' },
        { status: 400 }
      );
    }

    // Security: a user may only read their own message logs unless ADMIN
    const isAdmin = auth.user.role === 'ADMIN';
    if (!isAdmin && senderId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: you can only view your own message logs' },
        { status: 403 }
      );
    }

    let query = supabase
      .from('message_logs')
      .select('*')
      .eq('sender_id', senderId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (channel && VALID_CHANNELS.includes(channel as typeof VALID_CHANNELS[number])) {
      query = query.eq('channel', channel);
    }

    if (status && VALID_STATUSES.includes(status as typeof VALID_STATUSES[number])) {
      query = query.eq('status', status);
    }

    const { data: messages, error } = await query;

    if (error) throw error;

    return NextResponse.json({
      success: true,
      data: messages || [],
    });
  } catch (error) {
    console.error('GET /api/messages error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
