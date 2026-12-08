/**
 * StayEg — Rent record helpers (server-only)
 * ==========================================
 * Rent lives in the `payments` table (type='RENT'). The month of a record is
 * derived from `due_date` (fallback `paid_date`, fallback `created_at`).
 *
 * `ensureMonthRentRecord` gives every active tenant a PENDING rent record for
 * the current month as soon as they onboard — the owner's Rent page then shows
 * exactly who is pending without any manual setup.
 */

import { supabase } from '@/lib/supabase';

export function rentMonthOf(p: { due_date?: string | null; paid_date?: string | null; created_at?: string | null }): string {
  const src = p.due_date || p.paid_date || p.created_at || '';
  return String(src).slice(0, 7);
}

/**
 * Create the PENDING rent record for `month` (default: current) unless one
 * already exists for that user+pg+month. Returns the created record id or null
 * (existing / failure).
 */
export async function ensureMonthRentRecord(opts: {
  userId: string;
  pgId: string;
  amount: number;
  dueDay?: number;
  month?: string;
}): Promise<string | null> {
  const month = /^\d{4}-\d{2}$/.test(String(opts.month)) ? String(opts.month) : new Date().toISOString().slice(0, 7);
  const dueDay = Number(opts.dueDay) > 0 && Number(opts.dueDay) <= 28 ? Number(opts.dueDay) : 5;
  const [year, mon] = month.split('-').map(Number);
  const dueDate = new Date(Date.UTC(year, mon - 1, dueDay));

  // Dedupe: any existing RENT record for user+pg whose derived month matches
  const { data: existing } = await supabase
    .from('payments')
    .select('id, due_date, paid_date, created_at')
    .eq('user_id', opts.userId)
    .eq('pg_id', opts.pgId)
    .eq('type', 'RENT')
    .in('status', ['PENDING', 'OVERDUE', 'COMPLETED', 'PAID'])
    .order('created_at', { ascending: false })
    .limit(50);
  if ((existing ?? []).some((p) => rentMonthOf(p as Record<string, string>) === month)) return null;

  const { data, error } = await supabase
    .from('payments')
    .insert({
      user_id: opts.userId,
      pg_id: opts.pgId,
      booking_id: null,
      amount: Math.max(0, Number(opts.amount) || 0),
      type: 'RENT',
      status: 'PENDING',
      due_date: dueDate.toISOString(),
    })
    .select('id')
    .single();
  if (error) {
    console.error('ensureMonthRentRecord failed:', error.message);
    return null;
  }
  return (data?.id as string) || null;
}
