/**
 * PG daily expense diary — activity_log ledger (entity_type PG_EXPENSE).
 * A simple "diary" for day-to-day PG expenses (groceries, repairs, bills, staff…).
 *
 * GET    /api/owner/expenses?ownerId=... [&pgId=] [&month=YYYY-MM]
 *        → { entries, summary: { total, byCategory: {cat: amount}, byDate: {date: amount}, days } }
 * POST   /api/owner/expenses { pgId, date, category, amount, description?, method? }
 * DELETE /api/owner/expenses?id=...
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole, assertPgOwnership } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { opsList, opsInsert, opsDelete } from '@/lib/pg-ops';

const CATEGORIES = ['GROCERIES', 'REPAIRS', 'BILLS', 'STAFF', 'SUPPLIES', 'RENT', 'OTHER'];

export async function GET(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const sp = new URL(request.url).searchParams;
  const ownerId = auth.user.role === 'OWNER' ? auth.user.id : (sp.get('ownerId') || auth.user.id);
  const pgId = sp.get('pgId');
  const month = sp.get('month'); // YYYY-MM

  const rows = await opsList('PG_EXPENSE', { ownerId, pgId: pgId || undefined, limit: 1000 });
  let entries = rows
    .map((r) => ({ id: r.id, createdAt: r.createdAt, ...(r.details as Record<string, unknown>) }))
    .filter((e) => String(e.date || '').match(/^\d{4}-\d{2}-\d{2}$/));

  if (month) entries = entries.filter((e) => String(e.date).startsWith(month));
  entries.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const byCategory: Record<string, number> = {};
  const byDate: Record<string, number> = {};
  let total = 0;
  for (const e of entries) {
    const amt = Number(e.amount) || 0;
    total += amt;
    byCategory[String(e.category || 'OTHER')] = (byCategory[String(e.category || 'OTHER')] || 0) + amt;
    byDate[String(e.date)] = (byDate[String(e.date)] || 0) + amt;
  }

  return NextResponse.json({
    entries,
    summary: { total, byCategory, byDate, count: entries.length },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const pgId = String(body?.pgId || '');
  const date = String(body?.date || '');
  const amount = Number(body?.amount);
  if (!pgId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'pgId, a valid date and a positive amount are required' }, { status: 400 });
  }

  const deny = await assertPgOwnership(request, pgId);
  if (deny) return deny;

  const { data: pg } = await supabase.from('pgs').select('name').eq('id', pgId).single();

  const details = {
    pgId,
    pgName: (pg as { name?: string } | null)?.name || '',
    date,
    category: CATEGORIES.includes(String(body?.category)) ? String(body.category) : 'OTHER',
    amount: Math.round(amount * 100) / 100,
    description: String(body?.description || '').slice(0, 300),
    method: String(body?.method || 'CASH').slice(0, 20),
    updatedAt: new Date().toISOString(),
  };

  const id = await opsInsert('PG_EXPENSE', pgId, auth.user.id, pgId, details);
  if (!id) return NextResponse.json({ error: 'Could not save expense' }, { status: 500 });
  return NextResponse.json({ success: true, id }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSessionWithRole(request, ['OWNER', 'ADMIN']);
  if ('error' in auth) return auth.error;

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const ok = await opsDelete(id, auth.user.id);
  if (!ok) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
