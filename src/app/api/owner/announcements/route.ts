/**
 * PG announcements — owner broadcasts to tenants.
 *
 * GET    /api/owner/announcements?ownerId=... [&pgId=...]   — owner history
 * POST   /api/owner/announcements { pgId, title, message, audience: 'ALL'|'SELECTED', tenantIds? }
 *        → delivers a USER_NOTIFICATION to every recipient immediately
 * DELETE /api/owner/announcements?id=...                    — remove from history
 *
 * Stored in the activity_log ledger (entity_type PG_ANNOUNCEMENT, entity_id=pgId).
 * Delivery uses the same USER_NOTIFICATION ledger that the tenant bell reads.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { opsList, opsInsert, opsDelete } from '@/lib/pg-ops';
import { notifyUser } from '@/lib/user-notifications';

export async function GET(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const sp = new URL(request.url).searchParams;
  const ownerId = auth.user.role === 'OWNER' ? auth.user.id : (sp.get('ownerId') || auth.user.id);
  const pgId = sp.get('pgId');

  const rows = await opsList('PG_ANNOUNCEMENT', { ownerId, pgId: pgId || undefined, limit: 100 });
  const announcements = rows.map((r) => ({ id: r.id, createdAt: r.createdAt, ...(r.details as Record<string, unknown>) }));
  return NextResponse.json({ announcements });
}

export async function POST(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const pgId = String(body?.pgId || '');
  const title = String(body?.title || '').trim();
  const message = String(body?.message || '').trim();
  const audience = body?.audience === 'SELECTED' ? 'SELECTED' : 'ALL';
  const tenantIds: string[] = audience === 'SELECTED' && Array.isArray(body?.tenantIds) ? body.tenantIds.map(String) : [];

  if (!pgId || !title || !message) {
    return NextResponse.json({ error: 'pgId, title and message are required' }, { status: 400 });
  }
  if (audience === 'SELECTED' && tenantIds.length === 0) {
    return NextResponse.json({ error: 'Select at least one tenant for a targeted announcement' }, { status: 400 });
  }

  const deny = await assertPgOwnership(request, pgId);
  if (deny) return deny;

  const { data: pg } = await supabase.from('pgs').select('name').eq('id', pgId).single();
  const pgName = (pg as { name?: string } | null)?.name || 'your PG';

  // Resolve recipients
  let recipients: string[] = tenantIds;
  if (audience === 'ALL') {
    const { data: bookings } = await supabase
      .from('bookings')
      .select('user_id')
      .eq('pg_id', pgId)
      .in('status', ['ACTIVE', 'CONFIRMED']);
    recipients = Array.from(new Set((bookings ?? []).map((b: { user_id: string }) => b.user_id)));
  }
  if (recipients.length === 0) {
    return NextResponse.json({ error: 'No active tenants found in this PG to notify' }, { status: 400 });
  }

  // Deliver notifications (never blocks on individual failures)
  const results = await Promise.allSettled(
    recipients.map((uid) => notifyUser(uid, title, message, 'INFO', { kind: 'pg-announcement', pgId, pgName }))
  );
  const delivered = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;

  const rowId = await opsInsert('PG_ANNOUNCEMENT', pgId, auth.user.id, pgId, {
    title,
    message,
    audience,
    tenantIds: audience === 'SELECTED' ? tenantIds : [],
    pgName,
    recipientCount: recipients.length,
    deliveredCount: delivered,
    sentBy: auth.user.name || 'Owner',
  });

  if (!rowId) return NextResponse.json({ error: 'Could not save announcement' }, { status: 500 });

  return NextResponse.json({ success: true, id: rowId, recipientCount: recipients.length, deliveredCount: delivered }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const ok = await opsDelete(id, auth.user.id);
  if (!ok) return NextResponse.json({ error: 'Announcement not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
