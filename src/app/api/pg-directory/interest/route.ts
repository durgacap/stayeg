/**
 * POST /api/pg-directory/interest — tenant expresses interest in a directory PG
 * GET  /api/pg-directory/interest — my submitted interests
 *
 * Types: 'INTEREST' (general), 'VISIT' (schedule visit), 'BOOKING' (booking request)
 * Stored in activity_log ledger (entity_type=PG_INTEREST, entity_id=<directory id>).
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';
import { ledgerFetch, ledgerInsert, ledgerUpdateDetails } from '@/lib/directory-ledger';
import { notifyUser } from '@/lib/user-notifications';

interface InterestBody {
  directoryId?: string;
  type?: 'INTEREST' | 'VISIT' | 'BOOKING';
  name?: string;
  phone?: string;
  moveInDate?: string;
  sharing?: string;
  message?: string;
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; name?: string; email: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = (await request.json()) as InterestBody;
    const directoryId = (body.directoryId || '').trim();
    if (!directoryId) return NextResponse.json({ error: 'directoryId is required' }, { status: 400 });

    const type = body.type === 'VISIT' || body.type === 'BOOKING' ? body.type : 'INTEREST';

    // Validate the listing exists
    const { data: pg, error: pgErr } = await supabase
      .from('pg_directory_imports')
      .select('id,pg_name,area')
      .eq('id', directoryId)
      .limit(1);
    if (pgErr || !pg?.[0]) return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    const listing = pg[0] as { id: string; pg_name: string; area: string };

    // Dedupe: one active interest per user per listing (withdrawn can re-apply)
    const existing = await ledgerFetch('PG_INTEREST', { entityId: directoryId, userId: user.id, limit: 10 });
    const active = existing.find((i) => i.details.status !== 'WITHDRAWN');
    if (active) {
      await ledgerUpdateDetails(active.id, {
        type,
        name: body.name || active.details.name || user.name || '',
        phone: body.phone || active.details.phone || '',
        moveInDate: body.moveInDate || active.details.moveInDate || null,
        sharing: body.sharing || active.details.sharing || null,
        message: body.message || active.details.message || '',
        status: 'NEW',
      });
      return NextResponse.json({ ok: true, interestId: active.id, updated: true });
    }

    const inserted = await ledgerInsert('PG_INTEREST', directoryId, {
      userId: user.id,
      userEmail: user.email,
      name: body.name || user.name || '',
      phone: body.phone || '',
      type,
      moveInDate: body.moveInDate || null,
      sharing: body.sharing || null,
      message: body.message || '',
      status: 'NEW',
      pgName: listing.pg_name,
      pgArea: listing.area,
    });
    if (!inserted) return NextResponse.json({ error: 'Failed to record interest' }, { status: 500 });

    // Notification for the tenant (auto-generated receipt)
    await notifyUser(
      user.id,
      type === 'BOOKING' ? 'Booking request received' : type === 'VISIT' ? 'Visit request received' : 'Interest recorded',
      `StayEg received your ${type === 'BOOKING' ? 'booking request' : type === 'VISIT' ? 'visit request' : 'interest'} for ${listing.pg_name} (${listing.area}). Our team will contact you after owner verification is complete.`,
      'SUCCESS',
      { directoryId, interestId: inserted.id, kind: 'INTEREST' }
    );

    return NextResponse.json({ ok: true, interestId: inserted.id });
  } catch (error) {
    console.error('POST /api/pg-directory/interest error:', error);
    return NextResponse.json({ error: 'Failed to submit interest' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const rows = await ledgerFetch('PG_INTEREST', { userId: user.id, limit: 100 });
    const active = rows.filter((r) => r.details.status !== 'WITHDRAWN');

    // Hydrate listing info
    const ids = Array.from(new Set(active.map((r) => r.entity_id)));
    let listings: Record<string, { id: string; pg_name: string; area: string; directory_status: string }> = {};
    if (ids.length > 0) {
      const { data } = await supabase
        .from('pg_directory_imports')
        .select('id,pg_name,area,directory_status')
        .in('id', ids);
      const rows2 = (data as { id: string; pg_name: string; area: string; directory_status: string }[] | null) || [];
      listings = Object.fromEntries(rows2.map((l) => [l.id, l]));
    }

    const interests = active.map((r) => ({
      id: r.id,
      directoryId: r.entity_id,
      type: String(r.details.type || 'INTEREST'),
      status: String(r.details.status || 'NEW'),
      moveInDate: r.details.moveInDate || null,
      sharing: r.details.sharing || null,
      message: r.details.message || '',
      createdAt: r.created_at,
      listing: listings[r.entity_id] || null,
    }));

    return NextResponse.json({ interests });
  } catch (error) {
    console.error('GET /api/pg-directory/interest error:', error);
    return NextResponse.json({ error: 'Failed to load interests' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const sp = new URL(request.url).searchParams;
    const id = sp.get('id') || '';
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const rows = await ledgerFetch('PG_INTEREST', { userId: user.id, limit: 200 });
    const row = rows.find((r) => r.id === id);
    if (!row) return NextResponse.json({ error: 'Interest not found' }, { status: 404 });
    await ledgerUpdateDetails(id, { status: 'WITHDRAWN', withdrawnAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/pg-directory/interest error:', error);
    return NextResponse.json({ error: 'Failed to withdraw interest' }, { status: 500 });
  }
}
