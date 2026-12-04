/**
 * POST /api/offer-claim
 *
 * Founding-member offer form ("1,000 PG owners get one year free").
 * Persists the lead in the `owner_activation_leads` table (first-class row)
 * and mirrors the full legally-consented submission (why-join answer, consent
 * flags, source) into the `activity_log` ledger for audit.
 *
 * Body: {
 *   ownerName, pgName, area, phone, email, totalBeds,
 *   whyJoin,        // short answer
 *   consentData: boolean,   // permission to store & contact
 *   consentTerms: boolean,  // agreed to Terms & Privacy Policy
 * }
 *
 * Anti-spam: honeypot field `website` must be empty; phone/email format checks;
 * simple duplicate suppression per (phone | email) inside the table.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

function makeClaimCode(): string {
  // STG-<4 alnum>-<4 digits> — human-friendly, no 0/O/1/I ambiguity
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let core = '';
  for (let i = 0; i < 4; i++) core += alphabet[Math.floor(Math.random() * alphabet.length)];
  const num = String(Math.floor(1000 + Math.random() * 9000));
  return `STG-${core}-${num}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));

    // Honeypot — bots fill hidden fields; humans never see it
    if (String(body.website || '').trim().length > 0) {
      return NextResponse.json({ success: true, claimCode: 'STG-OK-0000' }); // silently accept
    }

    const ownerName = String(body.ownerName || '').trim();
    const pgName = String(body.pgName || '').trim();
    const area = String(body.area || '').trim();
    const phoneRaw = String(body.phone || '').replace(/\D/g, '');
    const email = String(body.email || '').trim().toLowerCase();
    const totalBeds = Number(body.totalBeds || 0);
    const whyJoin = String(body.whyJoin || '').trim().slice(0, 1000);
    const consentData = body.consentData === true;
    const consentTerms = body.consentTerms === true;

    /* ── validation ── */
    const errors: Record<string, string> = {};
    if (ownerName.length < 2) errors.ownerName = 'Please enter your full name';
    if (pgName.length < 2) errors.pgName = 'Please enter your PG name';
    if (area.length < 2) errors.area = 'Please enter the area or locality';
    if (phoneRaw.length < 10) errors.phone = 'Enter a valid 10-digit mobile number';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address';
    if (!totalBeds || totalBeds < 1 || totalBeds > 5000) errors.totalBeds = 'Enter your total bed count';
    if (whyJoin.length < 10) errors.whyJoin = 'Tell us briefly why you want to join (at least 10 characters)';
    if (!consentData) errors.consentData = 'Consent is required to store and process your details';
    if (!consentTerms) errors.consentTerms = 'Please accept the Terms and Privacy Policy';

    if (Object.keys(errors).length > 0) {
      return NextResponse.json({ error: 'VALIDATION', errors }, { status: 400 });
    }

    const phone = phoneRaw.length === 10 ? `+91${phoneRaw}` : `+${phoneRaw}`;

    /* ── duplicate suppression (same phone or email already applied) ── */
    const or = `phone.eq.${phone},email.eq.${email}`;
    const { data: existing } = await supabase
      .from('owner_activation_leads')
      .select('id,claim_code,created_at')
      .or(or)
      .limit(1);
    if (existing && existing.length > 0) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        claimCode: existing[0].claim_code,
        message: 'You have already applied with these details.',
      });
    }

    const claimCode = makeClaimCode();
    const now = new Date().toISOString();
    const leadId = `ownlead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    /* ── first-class lead row ── */
    const { error: insertError } = await supabase.from('owner_activation_leads').insert({
      id: leadId,
      owner_name: ownerName,
      pg_name: pgName,
      area,
      phone,
      email,
      total_beds: Math.round(totalBeds),
      claim_code: claimCode,
      subscription_status: 'APPLIED_FREE_YEAR_1',
      status: 'NEW_APPLICATION',
      owner_id: '',
      pg_id: '',
    });

    if (insertError) {
      console.error('POST /api/offer-claim insert error:', insertError.message);
      return NextResponse.json({ error: 'Could not save your application. Please try again.', code: 'DB_INSERT_FAILED' }, { status: 500 });
    }

    /* ── audit ledger row with the full consented submission ── */
    try {
      await supabase.from('activity_log').insert({
        owner_id: 'admin-1',
        action: 'OWNER_OFFER_APPLICATION',
        entity_type: 'OWNER_ACTIVATION_LEAD',
        entity_id: claimCode,
        details: JSON.stringify({
          claimCode,
          ownerName,
          pgName,
          area,
          phone,
          email,
          totalBeds: Math.round(totalBeds),
          whyJoin,
          consent: { dataStorage: consentData, termsPrivacy: consentTerms },
          source: 'public-offer-form',
          submittedAt: now,
        }),
      });
    } catch (e) {
      // Ledger mirror is best-effort; the lead row is authoritative
      console.warn('offer-claim ledger mirror failed (non-fatal)');
    }

    return NextResponse.json({
      success: true,
      claimCode,
      message: 'Application received! Save your claim ID — our team uses it to verify and onboard you.',
    });
  } catch (error) {
    console.error('POST /api/offer-claim error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
