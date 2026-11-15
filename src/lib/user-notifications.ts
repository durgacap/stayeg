/**
 * StayEg — User Notifications (activity_log ledger-backed)
 * ========================================================
 * The `notifications` table does not exist in this Supabase project (no SQL
 * access to create it), so user notifications live in the generic
 * `activity_log` ledger:
 *
 *   entity_type = 'USER_NOTIFICATION'
 *   entity_id   = <user id>
 *   details     = { title, message, type, is_read, data }
 *
 * Server-only module.
 */

import { ledgerFetch, ledgerInsert, ledgerUpdateDetails } from '@/lib/directory-ledger';

export interface UserNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  data: Record<string, unknown>;
  created_at: string;
}

export async function notifyUser(
  userId: string,
  title: string,
  message: string,
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR' = 'INFO',
  data: Record<string, unknown> = {}
): Promise<boolean> {
  if (!userId) return false;
  const inserted = await ledgerInsert('USER_NOTIFICATION', userId, {
    title,
    message,
    type,
    is_read: false,
    data,
  });
  return !!inserted;
}

export async function fetchUserNotifications(userId: string, limit = 50): Promise<UserNotification[]> {
  const rows = await ledgerFetch('USER_NOTIFICATION', { entityId: userId, limit });
  return rows.map((r) => ({
    id: r.id,
    user_id: userId,
    title: String(r.details.title || 'StayEg update'),
    message: String(r.details.message || ''),
    type: String(r.details.type || 'INFO'),
    is_read: r.details.is_read === true,
    data: (r.details.data as Record<string, unknown>) || {},
    created_at: r.created_at,
  }));
}

export async function countUnread(userId: string): Promise<number> {
  const rows = await ledgerFetch('USER_NOTIFICATION', { entityId: userId, limit: 200 });
  return rows.filter((r) => r.details.is_read !== true).length;
}

export async function markNotificationsRead(userId: string, id?: string): Promise<void> {
  const rows = await ledgerFetch('USER_NOTIFICATION', { entityId: userId, limit: 200 });
  const targets = id ? rows.filter((r) => r.id === id) : rows.filter((r) => r.details.is_read !== true);
  await Promise.all(targets.map((r) => ledgerUpdateDetails(r.id, { is_read: true, readAt: new Date().toISOString() })));
}

/** True if a notification with `data.kind` exists for the user within `days`. */
export async function hasRecentNotification(userId: string, kind: string, days = 30): Promise<boolean> {
  const rows = await ledgerFetch('USER_NOTIFICATION', { entityId: userId, limit: 200 });
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  return rows.some((r) => {
    const d = (r.details.data as Record<string, unknown>) || {};
    if (d.kind !== kind) return false;
    return new Date(r.created_at).getTime() >= since;
  });
}
