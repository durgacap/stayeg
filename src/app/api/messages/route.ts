// ================================================================
// MESSAGES API — Message history listing (message_logs table)
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { requireSession, requireSessionWithRole } from '@/lib/api-auth';
import { ledgerFetch } from '@/lib/directory-ledger';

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

    // message_logs table does not exist in this Supabase project —
    // message history lives in the activity_log ledger (entity_type=MESSAGE_LOG).
    const rows = await ledgerFetch('MESSAGE_LOG', { limit: 200 });
    let messages = rows
      .filter((r) => String(r.details.senderId || '') === senderId)
      .filter((r) => (channel && VALID_CHANNELS.includes(channel as typeof VALID_CHANNELS[number]) ? String(r.details.channel || '') === channel : true))
      .filter((r) => (status && VALID_STATUSES.includes(status as typeof VALID_STATUSES[number]) ? String(r.details.status || '') === status : true))
      .map((r) => ({
        id: r.id,
        sender_id: String(r.details.senderId || ''),
        recipient_id: String(r.details.recipientId || ''),
        recipient_name: String(r.details.recipientName || ''),
        recipient_phone: String(r.details.recipientPhone || ''),
        pg_id: r.details.pgId ? String(r.details.pgId) : null,
        pg_name: r.details.pgName ? String(r.details.pgName) : null,
        channel: String(r.details.channel || 'IN_APP'),
        title: String(r.details.title || ''),
        content: String(r.details.content || ''),
        message: String(r.details.content || ''),
        status: String(r.details.status || 'SENT'),
        isBulk: r.details.isBulk === true,
        recipientCount: Number(r.details.recipientCount || 1),
        created_at: r.created_at,
        createdAt: r.created_at,
      }));
    messages = messages.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 50);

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
