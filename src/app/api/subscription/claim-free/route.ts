/**
 * POST /api/subscription/claim-free
 *
 * Early-bird offer redemption for signed-in PG owners:
 * "First 1000 PG owners get 1 YEAR PRO free" (no credit card).
 *
 * Honesty contract:
 *  - Requires a real OWNER session (the offer is not for tenants/admins).
 *  - Persists a first-class row in `owner_activation_leads` with
 *    subscription_status = 'PRO_FREE_YEAR_1_CLAIMED' and mirrors an audit
 *    ledger entry in `activity_log`. Nothing is invented client-side.
 *  - Idempotent per owner: re-claiming returns the original claim code.
 *  - Capacity-fair: when 1000 claims exist the offer is closed (409),
 *    never silently granted.
 *
 * Body: { plan?: 'pro-yearly', type?: 'early_bird' }
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';

const OFFER_CAPACITY = 1000;

function makeClaimCode(): string {
  // PRO-<8 alnum> — distinct from the STG directory-claim code namespace
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let core = '';
  for (let i = 0; i < 8; i++) core += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `PRO-${core}`;
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    if (authResult.user.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'This early-bird offer is only for PG owner accounts.' },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const plan = String(body.plan || 'pro-yearly');
    const type = String(body.type || 'early_bird');
    if (plan !== 'pro-yearly' || type !== 'early_bird') {
      return NextResponse.json(
        { error: 'Unknown offer. Only the pro-yearly early-bird claim is available.' },
        { status: 400 },
      );
    }

    const ownerId = String(authResult.user.id);

    /* ── idempotent: return the existing claim instead of double-granting ── */
    const { data: existing, error: existingErr } = await supabase
      .from('owner_activation_leads')
      .select('id,claim_code,created_at')
      .eq('owner_id', ownerId)
      .eq('subscription_status', 'PRO_FREE_YEAR_1_CLAIMED')
      .limit(1);
    if (existingErr) {
      console.error('claim-free lookup error:', existingErr.message);
    } else if (existing && existing.length > 0) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        plan: 'pro-yearly',
        claimCode: existing[0].claim_code,
        claimedAt: existing[0].created_at,
        message: 'Your 1 Year Pro early-bird offer is already active.',
      });
    }

    /* ── capacity check: first 1000 owners only, counted from real rows ── */
    const { count, error: countErr } = await supabase
      .from('owner_activation_leads')
      .select('id', { count: 'exact', head: true })
      .eq('subscription_status', 'PRO_FREE_YEAR_1_CLAIMED');
    if (countErr) {
      console.error('claim-free count error:', countErr.message);
      return NextResponse.json(
        { error: 'Could not verify offer availability. Please try again.' },
        { status: 500 },
      );
    }
    if ((count ?? 0) >= OFFER_CAPACITY) {
      return NextResponse.json(
        { error: 'OFFER_CLOSED', message: 'The first 1000 early-bird spots are filled. Paid plans are available in the pricing table.' },
        { status: 409 },
      );
    }

    /* ── persist the claim as a first-class lead row ── */
    const claimCode = makeClaimCode();
    const now = new Date().toISOString();
    const leadId = `ownlead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    const { error: insertError } = await supabase.from('owner_activation_leads').insert({
      id: leadId,
      owner_name: String(authResult.user.name || authResult.user.email || 'PG Owner').slice(0, 100),
      pg_name: '',
      area: '',
      phone: '',
      email: String(authResult.user.email || '').toLowerCase(),
      total_beds: 0,
      claim_code: claimCode,
      subscription_status: 'PRO_FREE_YEAR_1_CLAIMED',
      status: 'EARLY_BIRD_CLAIMED',
      owner_id: ownerId,
      pg_id: '',
    });

    if (insertError) {
      console.error('claim-free insert error:', insertError.message);
      return NextResponse.json(
        { error: 'Could not save your claim. Please try again.', code: 'DB_INSERT_FAILED' },
        { status: 500 },
      );
    }

    /* ── audit ledger mirror (best-effort) ── */
    try {
      await supabase.from('activity_log').insert({
        owner_id: ownerId,
        action: 'SUBSCRIPTION_FREE_YEAR_CLAIMED',
        entity_type: 'OWNER_ACTIVATION_LEAD',
        entity_id: claimCode,
        details: JSON.stringify({
          claimCode,
          plan: 'pro-yearly',
          type: 'early_bird',
          source: 'owner-pricing-page',
          claimedAt: now,
        }),
      });
    } catch {
      // Ledger mirror is best-effort; the lead row is authoritative
    }

    return NextResponse.json({
      success: true,
      plan: 'pro-yearly',
      claimCode,
      claimedAt: now,
      message: '1 Year Pro activated for your account.',
    });
  } catch (error) {
    console.error('POST /api/subscription/claim-free error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
