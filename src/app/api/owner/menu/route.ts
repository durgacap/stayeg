/**
 * PG weekly menu plans — activity_log ledger (entity_type PG_MENU_ENTRY).
 *
 * GET  /api/owner/menu?pgId=...            — owner: full week menu for a PG
 * GET  /api/owner/menu?tenantView=1        — tenant: menu for their active PG
 * PUT  /api/owner/menu { pgId, entries:[{dayOfWeek, mealType, items}] }
 *                                          — batch upsert (missing days kept)
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession, requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { opsList, opsListScoped, opsInsert, opsReplaceDetails, opsDelete } from '@/lib/pg-ops';

const MEALS = ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as const;

function validMeal(m: unknown): m is typeof MEALS[number] {
  return typeof m === 'string' && (MEALS as readonly string[]).includes(m);
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;

  const sp = new URL(request.url).searchParams;
  const pgId = sp.get('pgId');

  // Tenant convenience read: menu of the PG they actively stay in.
  if (sp.get('tenantView') === '1') {
    const { data: bookings } = await supabase
      .from('bookings')
      .select('pg_id')
      .eq('user_id', auth.user.id)
      .in('status', ['ACTIVE', 'CONFIRMED'])
      .limit(1);
    const tenantPgId = (bookings?.[0] as { pg_id?: string } | undefined)?.pg_id;
    if (!tenantPgId) return NextResponse.json({ entries: [], pgId: null });
    const rows = await opsListScoped('PG_MENU_ENTRY', { entityId: tenantPgId, newestFirst: false, limit: 200 });
    const entries = rows
      .map((r) => ({ id: r.id, ...(r.details as Record<string, unknown>) }))
      .filter((e) => validMeal(e.mealType));
    return NextResponse.json({ entries, pgId: tenantPgId });
  }

  if (!pgId) return NextResponse.json({ error: 'pgId is required' }, { status: 400 });
  const deny = await assertPgOwnership(request, pgId);
  if (deny) return deny;

  const rows = await opsList('PG_MENU_ENTRY', { ownerId: auth.user.id, entityId: pgId, newestFirst: false, limit: 200 });
  const entries = rows.map((r) => ({ id: r.id, ...(r.details as Record<string, unknown>) }));
  return NextResponse.json({ entries });
}

export async function PUT(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const pgId = body?.pgId;
  const entries = Array.isArray(body?.entries) ? body.entries : null;
  if (!pgId || !entries) return NextResponse.json({ error: 'pgId and entries are required' }, { status: 400 });

  const deny = await assertPgOwnership(request, String(pgId));
  if (deny) return deny;

  // Validate entries: dayOfWeek 0-6, mealType in MEALS, items <= 1000 chars
  const clean = entries
    .filter((e: Record<string, unknown>) => Number.isInteger(Number(e.dayOfWeek)) && Number(e.dayOfWeek) >= 0 && Number(e.dayOfWeek) <= 6 && validMeal(e.mealType))
    .map((e: Record<string, unknown>) => ({
      dayOfWeek: Number(e.dayOfWeek),
      mealType: e.mealType,
      items: String(e.items ?? '').slice(0, 1000),
      updatedAt: new Date().toISOString(),
    }));

  // Load existing rows for this PG and diff by (dayOfWeek, mealType)
  const existing = await opsList('PG_MENU_ENTRY', { ownerId: auth.user.id, entityId: String(pgId), newestFirst: false, limit: 200 });
  const keyOf = (d: unknown, m: unknown) => `${d}|${m}`;
  const existingByKey = new Map(existing.map((r) => [keyOf(r.details.dayOfWeek, r.details.mealType), r]));

  let saved = 0;
  const seen = new Set<string>();
  for (const e of clean) {
    const key = keyOf(e.dayOfWeek, e.mealType);
    seen.add(key);
    const hit = existingByKey.get(key);
    if (hit) {
      await opsReplaceDetails(hit.id, auth.user.id, e);
    } else {
      await opsInsert('PG_MENU_ENTRY', String(pgId), auth.user.id, String(pgId), e);
    }
    saved += 1;
  }
  // Remove rows that were cleared (empty items) or no longer present
  for (const [key, row] of existingByKey) {
    const stillThere = clean.find((e: { dayOfWeek: number; mealType: string }) => keyOf(e.dayOfWeek, e.mealType) === key);
    const itemsEmpty = stillThere ? String(stillThere.items || '').trim() === '' : true;
    if (!stillThere || itemsEmpty) await opsDelete(row.id, auth.user.id);
  }

  return NextResponse.json({ success: true, saved });
}
