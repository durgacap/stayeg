/**
 * Notifications API — StayEg v1.3
 *
 * Backed by the activity_log ledger (entity_type=USER_NOTIFICATION) because
 * no dedicated notifications table exists in this Supabase project.
 *
 * GET  /api/notifications          — List user notifications (+ unread_count)
 * POST /api/notifications          — Create notification
 * PUT  /api/notifications          — Mark as read ({id} or {markAll: true})
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import {
  fetchUserNotifications,
  countUnread,
  markNotificationsRead,
  notifyUser,
} from '@/lib/user-notifications';
import { ledgerDelete } from '@/lib/directory-ledger';

// GET /api/notifications — List user's notifications
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get('unread') === 'true';

    const all = await fetchUserNotifications(authResult.user.id, 50);
    const notifications = unreadOnly ? all.filter((n) => !n.is_read) : all;
    const unreadCount = await countUnread(authResult.user.id);

    return NextResponse.json({
      notifications,
      unread_count: unreadCount,
    });
  } catch (error) {
    console.error('GET /api/notifications error:', error);
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 });
  }
}

// POST /api/notifications — Create notification
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { userId, title, message, type, data } = body;

    // Users can only create notifications for themselves
    const targetUserId = authResult.user.role === 'TENANT' ? authResult.user.id : userId;
    if (!targetUserId || !title || !message) {
      return NextResponse.json({ error: 'userId, title, and message required' }, { status: 400 });
    }

    const ok = await notifyUser(targetUserId, String(title), String(message), type || 'INFO', data || {});
    if (!ok) return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error('POST /api/notifications error:', error);
    return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
  }
}

// PUT /api/notifications — Mark as read
export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { id, markAll } = body;

    await markNotificationsRead(authResult.user.id, markAll ? undefined : id);

    return NextResponse.json({
      success: true,
      message: markAll ? 'All notifications marked as read' : 'Notification marked as read',
    });
  } catch (error) {
    console.error('PUT /api/notifications error:', error);
    return NextResponse.json({ error: 'Failed to update notification' }, { status: 500 });
  }
}

// DELETE /api/notifications?id=<notification id> — delete one of MY notifications
export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id query parameter required' }, { status: 400 });
    }

    // Ownership check: the notification row must belong to the caller.
    const mine = await fetchUserNotifications(authResult.user.id, 200);
    const target = mine.find((n) => n.id === id);
    if (!target) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
    }

    const ok = await ledgerDelete(id);
    if (!ok) return NextResponse.json({ error: 'Failed to delete notification' }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/notifications error:', error);
    return NextResponse.json({ error: 'Failed to delete notification' }, { status: 500 });
  }
}
