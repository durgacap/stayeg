// ================================================================
// MESSAGES SEND API — Send reminders + mass messaging
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { getWhatsAppLink } from '@/lib/whatsapp';
import { requireSessionWithRole } from '@/lib/api-auth';
import { ledgerInsert } from '@/lib/directory-ledger';
import { notifyUser } from '@/lib/user-notifications';

// Valid recipient types
const VALID_RECIPIENT_TYPES = ['individual', 'by_pg', 'all'] as const;
type RecipientType = (typeof VALID_RECIPIENT_TYPES)[number];

// Valid channels
const VALID_CHANNELS = ['whatsapp', 'in_app', 'both'] as const;
type Channel = (typeof VALID_CHANNELS)[number];

// Map title keywords to notification type
function inferNotificationType(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('rent') || lower.includes('payment') || lower.includes('due')) {
    return 'RENT_DUE';
  }
  if (lower.includes('booking')) {
    return 'BOOKING_UPDATE';
  }
  if (lower.includes('complaint')) {
    return 'COMPLAINT_UPDATE';
  }
  if (lower.includes('maintenance')) {
    return 'MAINTENANCE';
  }
  if (lower.includes('welcome')) {
    return 'WELCOME';
  }
  if (lower.includes('mass') || lower.includes('broadcast') || lower.includes('announcement')) {
    return 'MASS_MESSAGE';
  }
  return 'GENERAL';
}

// Replace template variables in a message string
function replaceTemplateVars(
  message: string,
  vars: Record<string, string | number | null | undefined>
): string {
  let result = message;
  for (const [key, value] of Object.entries(vars)) {
    const placeholder = `{{${key}}}`;
    if (result.includes(placeholder)) {
      result = result.replaceAll(placeholder, String(value ?? ''));
    }
  }
  return result;
}

// POST: Send messages to tenants (OWNER/ADMIN only; senderId forced to session user)
export async function POST(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
    if ('error' in auth) return auth.error;

    if (!isSupabaseReady()) {
      return NextResponse.json({ success: false, error: 'Database not configured' }, { status: 503 });
    }

    const body = await request.json();
    const {
      senderId: requestedSenderId,
      recipientType,
      recipientIds,
      pgId,
      title,
      message,
      channel,
      pgName,
    } = body as {
      senderId: string;
      recipientType: string;
      recipientIds?: string[];
      pgId?: string;
      title: string;
      message: string;
      channel: string;
      pgName?: string;
    };

    // Security: the sender is always the authenticated user (ADMIN may impersonate)
    const senderId = auth.user.role === 'ADMIN' && requestedSenderId ? requestedSenderId : auth.user.id;

    if (!senderId) {
      return NextResponse.json({ success: false, error: 'senderId is required' }, { status: 400 });
    }
    if (!recipientType || !VALID_RECIPIENT_TYPES.includes(recipientType as RecipientType)) {
      return NextResponse.json({ success: false, error: `recipientType must be one of: ${VALID_RECIPIENT_TYPES.join(', ')}` }, { status: 400 });
    }
    if (recipientType === 'individual' && (!Array.isArray(recipientIds) || recipientIds.length === 0)) {
      return NextResponse.json({ success: false, error: 'recipientIds must be a non-empty array' }, { status: 400 });
    }
    if (recipientType === 'by_pg' && !pgId) {
      return NextResponse.json({ success: false, error: 'pgId is required for by_pg' }, { status: 400 });
    }
    if (!title || !title.trim()) {
      return NextResponse.json({ success: false, error: 'title is required' }, { status: 400 });
    }
    if (!message || !message.trim()) {
      return NextResponse.json({ success: false, error: 'message is required' }, { status: 400 });
    }
    if (!channel || !VALID_CHANNELS.includes(channel as Channel)) {
      return NextResponse.json({ success: false, error: `channel must be one of: ${VALID_CHANNELS.join(', ')}` }, { status: 400 });
    }

    // Fetch tenant users
    let tenants: Array<{ id: string; name: string; phone: string | null }> = [];

    switch (recipientType as RecipientType) {
      case 'individual': {
        const { data } = await supabase
          .from('users')
          .select('id, name, phone')
          .in('id', recipientIds!)
          .eq('role', 'TENANT');
        tenants = (data || []) as typeof tenants;
        break;
      }
      case 'by_pg': {
        const { data: bookings } = await supabase
          .from('bookings')
          .select('user_id')
          .eq('pg_id', pgId!)
          .in('status', ['CONFIRMED', 'ACTIVE']);
        const userIds = [...new Set((bookings || []).map(b => b.user_id))];
        if (userIds.length > 0) {
          const { data } = await supabase
            .from('users')
            .select('id, name, phone')
            .in('id', userIds);
          tenants = (data || []) as typeof tenants;
        }
        break;
      }
      case 'all': {
        const { data: ownedPGs } = await supabase
          .from('pgs')
          .select('id')
          .eq('owner_id', senderId);
        const pgIds = (ownedPGs || []).map(pg => pg.id);
        if (pgIds.length > 0) {
          const { data: bookings } = await supabase
            .from('bookings')
            .select('user_id')
            .in('pg_id', pgIds)
            .in('status', ['CONFIRMED', 'ACTIVE']);
          const userIds = [...new Set((bookings || []).map(b => b.user_id))];
          if (userIds.length > 0) {
            const { data } = await supabase
              .from('users')
              .select('id, name, phone')
              .in('id', userIds);
            tenants = (data || []) as typeof tenants;
          }
        }
        break;
      }
    }

    if (tenants.length === 0) {
      return NextResponse.json({ success: false, error: 'No tenants found' }, { status: 404 });
    }

    const notificationType = inferNotificationType(title.trim());
    let inAppCount = 0;
    let whatsappCount = 0;
    const whatsappLinks: Array<{ name: string; phone: string; link: string }> = [];

    let resolvedPgName = pgName || '';
    if (pgId && !resolvedPgName) {
      const { data: pg } = await supabase.from('pgs').select('name').eq('id', pgId).single();
      resolvedPgName = pg?.name || '';
    }

    for (const tenant of tenants) {
      const personalizedMessage = replaceTemplateVars(message, { name: tenant.name, pgName: resolvedPgName });

      if (channel === 'in_app' || channel === 'both') {
        // Ledger record for the owner's Sent History (message_logs table does not exist)
        await ledgerInsert('MESSAGE_LOG', senderId, {
          senderId,
          recipientId: tenant.id,
          recipientName: tenant.name || '',
          recipientPhone: tenant.phone || '',
          pgId: pgId || null,
          pgName: resolvedPgName || null,
          channel: 'IN_APP',
          title: title.trim(),
          content: personalizedMessage,
          status: 'SENT',
          isBulk: false,
          recipientCount: 1,
        });
        // Real in-app delivery: lands in the tenant's notification inbox
        await notifyUser(tenant.id, title.trim() || 'Message from your PG owner', personalizedMessage, 'INFO', { kind: 'chat', pgId: pgId || null });
        inAppCount++;
      }

      if (channel === 'whatsapp' || channel === 'both') {
        const waLink = getWhatsAppLink(tenant.phone || '', personalizedMessage);
        whatsappLinks.push({ name: tenant.name, phone: tenant.phone || '', link: waLink });
        whatsappCount++;
        await ledgerInsert('MESSAGE_LOG', senderId, {
          senderId,
          recipientId: tenant.id,
          recipientName: tenant.name || '',
          recipientPhone: tenant.phone || '',
          pgId: pgId || null,
          pgName: resolvedPgName || null,
          channel: 'WHATSAPP',
          title: title.trim(),
          content: personalizedMessage,
          status: 'SENT',
          isBulk: false,
          recipientCount: 1,
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: { sentCount: tenants.length, inAppCount, whatsappCount, whatsappLinks, notificationType },
    });
  } catch (error) {
    console.error('POST /api/messages/send error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
