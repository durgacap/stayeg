/**
 * POST /api/reviews/migrate — HONEST STATUS (was a false-success no-op).
 *
 * History: this route pretended to create the `reviews` table by calling
 * supabase.rpc('exec_sql') — an RPC that does not exist in this project —
 * and returned success:true even when it failed. That was dishonest and
 * hid a broken feature.
 *
 * Reality: the app does NOT need the `reviews` table anymore. Reviews are
 * stored persistently in the activity_log ledger (entity_type='PG_REVIEW'),
 * which requires no DDL and works on Vercel. If a dedicated table is ever
 * wanted, the founder can run supabase/migrations/004_create_reviews_table.sql
 * in the Supabase SQL Editor — no route can or should do DDL here.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  const authError = await requireAdminSecret(request);
  if (authError) return authError;

  return NextResponse.json({
    success: true,
    mode: 'ledger',
    message:
      'Reviews are stored in the activity_log ledger (entity_type=PG_REVIEW) — no migration needed. To create a dedicated table instead, run supabase/migrations/004_create_reviews_table.sql in the Supabase SQL Editor.',
  });
}
