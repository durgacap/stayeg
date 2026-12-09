import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import {
  chatFetch, chatInsert, chatMarkSeen, chatSummary, conversationKey, type ChatSide,
} from '@/lib/chat';
import { notifyUser } from '@/lib/user-notifications';

/**
 * /api/chat — real owner ↔ tenant conversations.
 *
 * GET  ?mode=conversations                    (OWNER/ADMIN) every tenant of
 *        the owner's PGs with last message + unread count.
 * GET  ?mode=thread&withUserId=<otherUserId>  the full thread between the
 *        caller and the other party (relation resolved via bookings), marks
 *        the caller's side as seen.
 * POST { toUserId, text }                     send a message; the recipient
 *        gets an in-app notification.
 *
 * Relation rules: an OWNER may chat with users who have a booking in one of
 * their PGs; a TENANT may chat with the owner of the PG they are booked in.
 */

interface TenantRow {
  id: string;
  name: string;
  phone: string | null;
  avatar: string | null;
  bookingId: string;
  pgId: string;
  pgName: string | null;
  bedNumber: number | null;
  status: string;
}

async function ownerTenants(ownerId: string): Promise<TenantRow[]> {
  const { data: pgs } = await supabase.from('pgs').select('id').eq('owner_id', ownerId);
  const pgIds = (pgs || []).map((p: { id: string }) => p.id);
  if (pgIds.length === 0) return [];

  const { data: bookings, error } = await supabase
    .from('bookings')
    .select('id, user_id, pg_id, status, bed:beds(bed_number), pg:pgs(id, name), user:users(id, name, phone, avatar)')
    .in('pg_id', pgIds)
    .in('status', ['ACTIVE', 'CONFIRMED', 'PENDING'])
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    console.error('chat ownerTenants error:', error.message);
    return [];
  }

  const seen = new Set<string>();
  return ((bookings || []) as Record<string, unknown>[]).flatMap((b) => {
    const user = b.user as { id?: string; name?: string; phone?: string; avatar?: string } | null;
    const pg = b.pg as { id?: string; name?: string } | null;
    const bed = b.bed as { bed_number?: number } | null;
    const uid = String(user?.id || b.user_id || '');
    if (!uid || seen.has(uid)) return [];
    seen.add(uid);
    return [{
      id: uid,
      name: String(user?.name || 'Tenant'),
      phone: (user?.phone as string) || null,
      avatar: (user?.avatar as string) || null,
      bookingId: String(b.id),
      pgId: String(pg?.id || b.pg_id || ''),
      pgName: String(pg?.name || 'PG'),
      bedNumber: bed?.bed_number ?? null,
      status: String(b.status || 'ACTIVE'),
    }];
  });
}

/** Owner id of the PG the given tenant is staying in (first live booking). */
async function ownerOfTenant(tenantId: string): Promise<string | null> {
  const { data: bookings } = await supabase
    .from('bookings')
    .select('pg:pgs(id, owner_id)')
    .eq('user_id', tenantId)
    .in('status', ['ACTIVE', 'CONFIRMED', 'PENDING'])
    .order('created_at', { ascending: false })
    .limit(1);
  const pg = (bookings?.[0] as { pg?: { owner_id?: string } } | undefined)?.pg;
  return String(pg?.owner_id || '') || null;
}

/** Does `otherId` have a booking in one of ownerId's PGs? */
async function isTenantOfOwner(otherId: string, ownerId: string): Promise<boolean> {
  const tenants = await ownerTenants(ownerId);
  return tenants.some((t) => t.id === otherId);
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    const me = auth.user;
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'thread';

    // ── Owner conversation list ──
    if (mode === 'conversations') {
      if (!['OWNER', 'ADMIN'].includes(me.role)) {
        return NextResponse.json({ success: false, error: 'Owner access required' }, { status: 403 });
      }
      const ownerId = me.id;
      const tenants = await ownerTenants(ownerId);
      const conversations = await Promise.all(tenants.map(async (t) => {
        const summary = await chatSummary(conversationKey(ownerId, t.id), 'owner');
        return { ...t, lastText: summary.lastText, lastAt: summary.lastAt, unread: summary.unread };
      }));
      conversations.sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));
      return NextResponse.json({ success: true, data: conversations });
    }

    // ── Tenant: resolve MY PG owner (for the chat UI entry point) ──
    if (mode === 'my-owner') {
      if (me.role !== 'TENANT') {
        return NextResponse.json({ success: false, error: 'Tenant access required' }, { status: 403 });
      }
      const ownerId = await ownerOfTenant(me.id);
      if (!ownerId) {
        return NextResponse.json({ success: true, data: null });
      }
      const { data: ownerRow } = await supabase
        .from('users')
        .select('id, name, phone, avatar')
        .eq('id', ownerId)
        .limit(1)
        .single();
      const owner = (ownerRow as { id?: string; name?: string; phone?: string; avatar?: string } | null) || null;
      return NextResponse.json({
        success: true,
        data: owner ? { id: String(owner.id), name: String(owner.name || 'PG Owner'), phone: (owner.phone as string) || null, avatar: (owner.avatar as string) || null } : null,
      });
    }

    // ── Thread ──
    const withUserId = String(searchParams.get('withUserId') || '');
    if (!withUserId) {
      return NextResponse.json({ success: false, error: 'withUserId is required' }, { status: 400 });
    }

    let ownerId: string | null = null;
    let tenantId: string | null = null;
    let readerSide: ChatSide = 'owner';

    if (me.role === 'TENANT') {
      ownerId = await ownerOfTenant(me.id);
      if (!ownerId || ownerId !== withUserId) {
        return NextResponse.json({ success: false, error: 'You can only chat with your PG owner' }, { status: 403 });
      }
      tenantId = me.id;
      readerSide = 'tenant';
    } else if (['OWNER', 'ADMIN'].includes(me.role)) {
      ownerId = me.id;
      tenantId = withUserId;
      if (!(await isTenantOfOwner(withUserId, ownerId))) {
        return NextResponse.json({ success: false, error: 'This user has no booking in your PGs' }, { status: 403 });
      }
      readerSide = 'owner';
    } else {
      return NextResponse.json({ success: false, error: 'Chat not available for this role' }, { status: 403 });
    }

    const key = conversationKey(ownerId, tenantId);
    const messages = await chatFetch(key, 300);
    void chatMarkSeen(key, readerSide).catch(() => null);

    return NextResponse.json({ success: true, data: { conversationKey: key, messages } });
  } catch (error) {
    console.error('GET /api/chat error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load chat' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;
    const me = auth.user;

    const body = await request.json().catch(() => null);
    const toUserId = String((body as { toUserId?: string } | null)?.toUserId || '');
    const text = String((body as { text?: string } | null)?.text || '').trim();
    if (!toUserId || !text) {
      return NextResponse.json({ success: false, error: 'toUserId and text are required' }, { status: 400 });
    }

    let ownerId: string | null = null;
    let tenantId: string | null = null;
    let fromSide: ChatSide = 'owner';
    let recipientId = toUserId;

    if (me.role === 'TENANT') {
      ownerId = await ownerOfTenant(me.id);
      if (!ownerId || ownerId !== toUserId) {
        return NextResponse.json({ success: false, error: 'You can only message your PG owner' }, { status: 403 });
      }
      tenantId = me.id;
      fromSide = 'tenant';
    } else if (['OWNER', 'ADMIN'].includes(me.role)) {
      ownerId = me.id;
      tenantId = toUserId;
      if (!(await isTenantOfOwner(toUserId, ownerId))) {
        return NextResponse.json({ success: false, error: 'This user has no booking in your PGs' }, { status: 403 });
      }
      fromSide = 'owner';
    } else {
      return NextResponse.json({ success: false, error: 'Chat not available for this role' }, { status: 403 });
    }

    const rowId = await chatInsert(ownerId, tenantId, me.id, fromSide, text);
    if (!rowId) {
      return NextResponse.json({ success: false, error: 'Could not send the message' }, { status: 500 });
    }

    // Recipient in-app notification (fire and forget)
    void notifyUser(
      recipientId,
      fromSide === 'owner' ? `New message from ${me.name || 'your PG owner'}` : `New message from ${me.name || 'tenant'}`,
      text.slice(0, 140),
      'INFO',
      { kind: 'chat', conversationKey: conversationKey(ownerId, tenantId), fromUserId: me.id }
    ).catch(() => null);

    return NextResponse.json({ success: true, data: { rowId } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/chat error:', error);
    return NextResponse.json({ success: false, error: 'Failed to send message' }, { status: 500 });
  }
}
