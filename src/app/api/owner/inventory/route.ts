/**
 * PG inventory management — activity_log ledger (entity_type PG_INVENTORY_ITEM).
 *
 * GET    /api/owner/inventory?ownerId=... [&pgId=]  — list items (all PGs or one)
 * POST   /api/owner/inventory { pgId, name, category, quantity, unit, minQuantity, notes? }
 * PUT    /api/owner/inventory { id, ...patch }      — edit item / adjust quantity
 * DELETE /api/owner/inventory?id=...
 *
 * Stock status is derived server-side: quantity <= 0 → OUT, < minQuantity → LOW, else OK.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { opsList, opsInsert, opsUpdateDetails, opsDelete } from '@/lib/pg-ops';

function stockStatus(quantity: number, minQuantity: number): 'OK' | 'LOW' | 'OUT' {
  if (quantity <= 0) return 'OUT';
  if (minQuantity > 0 && quantity < minQuantity) return 'LOW';
  return 'OK';
}

export async function GET(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const sp = new URL(request.url).searchParams;
  const ownerId = auth.user.role === 'OWNER' ? auth.user.id : (sp.get('ownerId') || auth.user.id);
  const pgId = sp.get('pgId');

  const rows = await opsList('PG_INVENTORY_ITEM', { ownerId, pgId: pgId || undefined, limit: 500 });
  const items = rows
    .map((r) => ({ id: r.id, createdAt: r.createdAt, ...(r.details as Record<string, unknown>) }))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const pgId = String(body?.pgId || '');
  const name = String(body?.name || '').trim();
  if (!pgId || !name) return NextResponse.json({ error: 'pgId and name are required' }, { status: 400 });

  const deny = await assertPgOwnership(request, pgId);
  if (deny) return deny;

  const { data: pg } = await supabase.from('pgs').select('name').eq('id', pgId).single();

  const quantity = Math.max(0, Number(body?.quantity) || 0);
  const minQuantity = Math.max(0, Number(body?.minQuantity) || 0);
  const details = {
    pgId,
    pgName: (pg as { name?: string } | null)?.name || '',
    name: name.slice(0, 120),
    category: String(body?.category || 'GENERAL').slice(0, 40),
    quantity,
    unit: String(body?.unit || 'pcs').slice(0, 20),
    minQuantity,
    status: stockStatus(quantity, minQuantity),
    notes: String(body?.notes || '').slice(0, 300),
    updatedAt: new Date().toISOString(),
  };

  const id = await opsInsert('PG_INVENTORY_ITEM', pgId, auth.user.id, pgId, details);
  if (!id) return NextResponse.json({ error: 'Could not save item' }, { status: 500 });
  return NextResponse.json({ success: true, id }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (typeof body?.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 120);
  if (typeof body?.category === 'string') patch.category = body.category.slice(0, 40);
  if (typeof body?.unit === 'string') patch.unit = body.unit.slice(0, 20);
  if (typeof body?.notes === 'string') patch.notes = body.notes.slice(0, 300);
  if (body?.quantity !== undefined) patch.quantity = Math.max(0, Number(body.quantity) || 0);
  if (body?.minQuantity !== undefined) patch.minQuantity = Math.max(0, Number(body.minQuantity) || 0);
  if (body?.deltaQuantity !== undefined) {
    // Quick +/- adjustments from the list UI
    const rows = await opsList('PG_INVENTORY_ITEM', { ownerId: auth.user.id, limit: 500 });
    const row = rows.find((r) => r.id === id);
    if (!row) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    patch.quantity = Math.max(0, (Number(row.details.quantity) || 0) + (Number(body.deltaQuantity) || 0));
  }

  // Derive stock status after merge
  const rows = await opsList('PG_INVENTORY_ITEM', { ownerId: auth.user.id, limit: 500 });
  const row = rows.find((r) => r.id === id);
  if (!row) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
  const merged = { ...row.details, ...patch } as Record<string, number | string>;
  patch.status = stockStatus(Number(merged.quantity) || 0, Number(merged.minQuantity) || 0);

  const ok = await opsUpdateDetails(id, auth.user.id, patch);
  if (!ok) return NextResponse.json({ error: 'Could not update item' }, { status: 500 });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const ok = await opsDelete(id, auth.user.id);
  if (!ok) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
