/**
 * POST /api/pg-directory/interest — tenant expresses interest in a directory PG
 * GET  /api/pg-directory/interest — my submitted interests
 *
 * Types: 'INTEREST' (general), 'VISIT' (schedule visit), 'BOOKING' (booking request)
 * Storage:
 *   - activity_log ledger (entity_type=PG_INTEREST) — legacy inbox compatibility
 *   - pg_interest_leads (structured lead pipeline: NEW_LEAD → CONTACTED → …)
 *   - pg_visit_schedules (structured visit scheduling for VISIT requests)
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';
import { ledgerFetch, ledgerInsert, ledgerUpdateDetails } from '@/lib/directory-ledger';
import { notifyUser } from '@/lib/user-notifications';
import { recordTelemetry } from '@/lib/backend/activity';

interface InterestBody {
  directoryId?: string;
  type?: 'INTEREST' | 'VISIT' | 'BOOKING';
  name?: string;
  phone?: string;
  email?: string;
  moveInDate?: string;
  sharing?: string;
  message?: string;
  visitTime?: string;
  pickupMode?: string;
  pickupLocation?: string;
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string; name?: string; email: string; phone?: string } }).user;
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
      await writeStructuredLead(user, listing, type, body);
      await notifyTenantAndOwner(user, listing, type, body, active.id, directoryId);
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

    // Structured tables (pg_interest_leads / pg_visit_schedules) + telemetry
    await writeStructuredLead(user, listing, type, body);

    // Tenant receipt + owner lead notification
    await notifyTenantAndOwner(user, listing, type, body, inserted.id, directoryId);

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

// ---------------------------------------------------------------------------
// Notifications: tenant receipt + owner lead alert (both non-fatal)
// ---------------------------------------------------------------------------

async function notifyTenantAndOwner(
  user: { id: string; name?: string; email?: string; phone?: string },
  listing: { id: string; pg_name: string; area: string },
  type: 'INTEREST' | 'VISIT' | 'BOOKING',
  body: InterestBody,
  interestId: string,
  directoryId: string
): Promise<void> {
  // 1) Tenant receipt
  try {
    await notifyUser(
      user.id,
      type === 'BOOKING' ? 'Booking request received' : type === 'VISIT' ? 'Visit request received' : 'Interest recorded',
      `StayEg received your ${type === 'BOOKING' ? 'booking request' : type === 'VISIT' ? 'visit request' : 'interest'} for ${listing.pg_name} (${listing.area}). Our team will contact you after owner verification is complete.`,
      'SUCCESS',
      { directoryId, interestId, kind: 'INTEREST' }
    );
  } catch (e) {
    console.error('tenant interest notification failed (non-fatal):', e);
  }

  // 2) Owner lead alert — resolve the owner from the access grants (directory
  //    id) or the promoted `pgs` row (source_directory_id). Skipped when the
  //    claimant IS the owner (self-test on own listing).
  try {
    const resolved = await resolveListingOwner(directoryId);
    if (resolved.ownerId && resolved.ownerId !== user.id) {
      const kindLabel = type === 'BOOKING' ? 'Booking request' : type === 'VISIT' ? 'Visit request' : 'New interest';
      const moveIn = body.moveInDate ? ` · Move-in: ${body.moveInDate}` : '';
      const sharing = body.sharing ? ` · Sharing: ${body.sharing}` : '';
      await notifyUser(
        resolved.ownerId,
        `${kindLabel} for ${listing.pg_name}`,
        `${body.name || user.name || 'A tenant'} (${body.phone || user.phone || 'no phone'}) sent a ${kindLabel.toLowerCase()} for your PG ${listing.pg_name}${moveIn}${sharing}.${body.message ? ` Message: "${String(body.message).slice(0, 160)}"` : ''} Open your dashboard → Tenants to follow up.`,
        type === 'BOOKING' ? 'SUCCESS' : 'INFO',
        { directoryId, interestId, kind: 'OWNER_LEAD', leadType: type }
      );
    }
  } catch (e) {
    console.error('owner lead notification failed (non-fatal):', e);
  }
}

// ---------------------------------------------------------------------------
// Owner resolution: find the owner of a directory listing (claimed or promoted)
// ---------------------------------------------------------------------------

async function resolveListingOwner(directoryId: string): Promise<{ ownerId: string | null; source: string }> {
  // 1) Active access grant on the directory id (claim fast-track writes both ids)
  const { data: grants } = await supabase
    .from('pg_owner_access_grants')
    .select('owner_user_id')
    .eq('pg_id', directoryId)
    .eq('is_active', true)
    .limit(1);
  if (grants?.[0]?.owner_user_id) {
    return { ownerId: String(grants[0].owner_user_id), source: 'grant' };
  }

  // 2) Promoted `pgs` row (source_directory_id → owner_id)
  const { data: pgs } = await supabase
    .from('pgs')
    .select('owner_id')
    .eq('source_directory_id', directoryId)
    .not('owner_id', 'is', null)
    .limit(1);
  if (pgs?.[0]?.owner_id) {
    return { ownerId: String(pgs[0].owner_id), source: 'promoted-pg' };
  }

  return { ownerId: null, source: 'none' };
}

// ---------------------------------------------------------------------------
// Structured writes: pg_interest_leads + pg_visit_schedules + telemetry
// Soft-fail — the ledger write above is the source of truth for the inbox.
// ---------------------------------------------------------------------------

async function writeStructuredLead(
  user: { id: string; name?: string; email?: string; phone?: string },
  listing: { id: string; pg_name: string; area: string },
  type: 'INTEREST' | 'VISIT' | 'BOOKING',
  body: InterestBody
): Promise<void> {
  try {
    const phone10 = (body.phone || user.phone || '').replace(/\D/g, '').slice(-10);

    // 1) pg_interest_leads — one active lead per (user, listing); upsert keeps
    //    the pipeline (NEW_LEAD → CONTACTED → CONVERTED) intact on re-submits
    const leadId = `pil-${user.id.slice(0, 18)}-${listing.id}`;
    await supabase.from('pg_interest_leads').upsert(
      {
        id: leadId,
        pg_id: listing.id,
        pg_name: listing.pg_name,
        area: listing.area || 'Bengaluru',
        tenant_name: body.name || user.name || 'StayEg Tenant',
        tenant_phone: phone10 || '',
        tenant_email: body.email || user.email || '',
        preferred_sharing: body.sharing || null,
        expected_move_in: body.moveInDate || null,
        notes: `${type}: ${body.message || '(no message)'}`.slice(0, 400),
        status: 'NEW_LEAD',
        user_id: user.id,
      },
      { onConflict: 'id' }
    );

    // 2) pg_visit_schedules — only for scheduled visit requests
    if (type === 'VISIT') {
      const visitDate = body.moveInDate || new Date().toISOString().slice(0, 10);
      const visitId = `vis-${user.id.slice(0, 18)}-${listing.id}`;
      await supabase.from('pg_visit_schedules').upsert(
        {
          id: visitId,
          pg_id: listing.id,
          pg_name: listing.pg_name,
          user_id: user.id,
          visitor_name: body.name || user.name || 'StayEg Visitor',
          visitor_phone: phone10 || '',
          visitor_email: body.email || user.email || '',
          visit_date: visitDate,
          visit_time: body.visitTime || 'FLEXIBLE',
          pickup_mode: body.pickupMode || 'BIKE_PICKUP',
          pickup_location: body.pickupLocation || null,
          status: 'CONFIRMED',
          area: listing.area || 'Bengaluru',
        },
        { onConflict: 'id' }
      );
    }

    // 3) Journey telemetry
    await recordTelemetry({
      userId: user.id,
      userName: user.name || null,
      userEmail: user.email || null,
      actionType: type === 'BOOKING' ? 'SUBMIT_BOOKING' : type === 'VISIT' ? 'SUBMIT_VISIT' : 'SUBMIT_INTEREST',
      screenName: 'PG_DIRECTORY_DETAIL',
      targetPgId: listing.id,
      targetPgName: listing.pg_name,
      details: body.moveInDate ? `move-in ${body.moveInDate}` : null,
    });
  } catch (e) {
    console.error('writeStructuredLead failed (non-fatal):', e instanceof Error ? e.message : e);
  }
}
