/**
 * POST /api/leads/guest  — capture a guest/visitor lead (public, rate-limited by shape)
 * GET  /api/leads/guest  — ADMIN: browse the guest CRM (guest_visitor_leads)
 *
 * Every guest action (searching, opening a PG detail, showing interest,
 * requesting a visit, requesting an OTP) upserts a row in
 * `guest_visitor_leads` so StayEg operations can follow up with visitors who
 * never created an account. Identity precedence: phone → email → visitor id.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSecret, requireSession } from '@/lib/api-auth';
import { supabase } from '@/lib/supabase';
import { upsertGuestLead } from '@/lib/backend/activity';

interface GuestLeadBody {
  visitorId?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  areaOfInterest?: string;
  sourceAction?: string;
  targetPgId?: string;
  targetPgName?: string;
  latitude?: number;
  longitude?: number;
  notes?: string;
}

const ALLOWED_SOURCES = new Set([
  'SEARCH',
  'VIEW_PG',
  'INTEREST',
  'VISIT',
  'BOOKING',
  'SMS_OTP',
  'EMAIL_OTP',
  'SIGNUP',
  'CLAIM',
  'CONTACT',
]);

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as GuestLeadBody;
    const visitorId = (body.visitorId || '').trim().slice(0, 64);
    const sourceAction = (body.sourceAction || '').trim().toUpperCase();

    if (!visitorId) {
      return NextResponse.json({ error: 'visitorId is required' }, { status: 400 });
    }
    if (!ALLOWED_SOURCES.has(sourceAction)) {
      return NextResponse.json({ error: 'Invalid sourceAction' }, { status: 400 });
    }

    const email = (body.email || '').trim().toLowerCase().slice(0, 120);
    const emailOk = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailOk) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
    }
    const phone = (body.phone || '').trim().slice(0, 20);
    const phoneDigits = phone.replace(/\D/g, '');
    if (phone && phoneDigits.length < 10) {
      return NextResponse.json({ error: 'Invalid phone' }, { status: 400 });
    }

    const leadId = await upsertGuestLead({
      visitorId,
      fullName: (body.fullName || '').trim().slice(0, 100) || null,
      email: email || null,
      phone: phone || null,
      areaOfInterest: (body.areaOfInterest || '').trim().slice(0, 80) || null,
      sourceAction,
      targetPgId: (body.targetPgId || '').trim().slice(0, 80) || null,
      targetPgName: (body.targetPgName || '').trim().slice(0, 120) || null,
      latitude: typeof body.latitude === 'number' ? body.latitude : null,
      longitude: typeof body.longitude === 'number' ? body.longitude : null,
      notes: (body.notes || '').trim().slice(0, 400) || null,
    });

    return NextResponse.json({ ok: !!leadId, leadId });
  } catch (error) {
    console.error('POST /api/leads/guest error:', error);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

export async function GET(request: NextRequest) {
  // Admin CRM view
  const adminError = await requireAdminSecret(request);
  if (adminError) {
    // Fall back to OWNER session: owners see leads for their own PGs
    const auth = await requireSession(request).catch(() => null);
    const user = auth && 'user' in auth ? auth.user : null;
    if (!user?.id) return adminError;
    if (user.role !== 'OWNER' && user.role !== 'ADMIN') return adminError;

    const { data: grants } = await supabase
      .from('pg_owner_access_grants')
      .select('pg_id')
      .eq('owner_user_id', user.id)
      .eq('is_active', true);
    const { data: ownedPgs } = await supabase.from('pgs').select('id').eq('owner_id', user.id);
    const pgIds = new Set([
      ...(grants || []).map((g) => g.pg_id),
      ...(ownedPgs || []).map((p) => p.id),
    ]);
    if (pgIds.size === 0) return NextResponse.json({ leads: [] });

    const { data: mine, error } = await supabase
      .from('guest_visitor_leads')
      .select('*')
      .in('target_pg_id', Array.from(pgIds))
      .order('last_active_at', { ascending: false })
      .limit(200);
    if (error) return NextResponse.json({ error: 'Failed to load leads' }, { status: 500 });
    return NextResponse.json({ leads: mine || [] });
  }

  try {
    const { data, error } = await supabase
      .from('guest_visitor_leads')
      .select('*')
      .order('last_active_at', { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return NextResponse.json({ leads: data || [] });
  } catch (error) {
    console.error('GET /api/leads/guest error:', error);
    return NextResponse.json({ error: 'Failed to load leads' }, { status: 500 });
  }
}
