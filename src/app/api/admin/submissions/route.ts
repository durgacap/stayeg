/**
 * /api/admin/submissions — Unified Company OS intake hub.
 *
 * Reads all durable Supabase submissions so the founder/team never misses:
 *   1. 1-Year Free Offer applications (owner_activation_leads + T&C ledger)
 *   2. App Reviews & Feedback (app_feature_feedbacks + APP_FEEDBACK ledger)
 *   3. Contact & General Requests (contact_submissions + CONTACT_MESSAGE ledger)
 *   4. Guest CRM Leads (guest_visitor_leads)
 *   5. Public Assistant Chats (activity_log entity_type = 'PUBLIC_CHAT')
 *
 * Auth: admin JWT session ONLY (requireAdminAuth).
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { requireAdminAuth } from '@/lib/admin-access';

const OFFER_STATUSES = new Set([
  'NEW_APPLICATION',
  'CONTACTED',
  'VERIFIED',
  'ONBOARDED',
  'REJECTED',
]);

function safeParseDetails(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  if (!isSupabaseReady()) {
    return NextResponse.json({
      success: true,
      offers: [],
      feedback: [],
      contacts: [],
      guestLeads: [],
      publicChats: [],
      counts: {
        offers: 0,
        offersNew: 0,
        feedback: 0,
        feedbackTenants: 0,
        feedbackOwners: 0,
        contacts: 0,
        guestLeads: 0,
        publicChats: 0,
      },
    });
  }

  try {
    const [
      offersRes,
      offerLedgerRes,
      feedbackRes,
      feedbackLedgerRes,
      contactsRes,
      contactLedgerRes,
      guestLeadsRes,
      publicChatLedgerRes,
    ] = await Promise.all([
      supabase
        .from('owner_activation_leads')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('activity_log')
        .select('id, entity_id, details, created_at')
        .eq('entity_type', 'OWNER_ACTIVATION_LEAD')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('app_feature_feedbacks')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('activity_log')
        .select('id, entity_id, details, created_at')
        .eq('entity_type', 'APP_FEEDBACK')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('contact_submissions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('activity_log')
        .select('id, entity_id, details, created_at')
        .eq('entity_type', 'CONTACT_MESSAGE')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('guest_visitor_leads')
        .select('*')
        .order('last_active_at', { ascending: false })
        .limit(200),
      supabase
        .from('activity_log')
        .select('id, entity_id, details, created_at')
        .eq('entity_type', 'PUBLIC_CHAT')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

    // 1) Enrich 1-Year Free Offer applications with whyJoin & T&C consent
    const offerLedgerByCode = new Map<string, Record<string, unknown>>();
    for (const row of offerLedgerRes.data || []) {
      const code = String(row.entity_id || '').trim();
      if (code && !offerLedgerByCode.has(code)) {
        offerLedgerByCode.set(code, safeParseDetails(row.details));
      }
    }

    const offers = (offersRes.data || []).map((row) => {
      const meta = offerLedgerByCode.get(String(row.claim_code || '')) || {};
      const consent = (meta.consent as { dataStorage?: boolean; termsPrivacy?: boolean } | undefined) || null;
      return {
        id: String(row.id),
        ownerName: String(row.owner_name || ''),
        pgName: String(row.pg_name || ''),
        area: String(row.area || ''),
        phone: String(row.phone || ''),
        email: String(row.email || ''),
        totalBeds: Number(row.total_beds || 0),
        claimCode: String(row.claim_code || ''),
        subscriptionStatus: String(row.subscription_status || ''),
        status: String(row.status || 'NEW_APPLICATION'),
        whyJoin: meta.whyJoin ? String(meta.whyJoin) : '',
        consentData: consent ? Boolean(consent.dataStorage) : null,
        consentTerms: consent ? Boolean(consent.termsPrivacy) : null,
        source: meta.source ? String(meta.source) : 'public-offer-form',
        createdAt: row.created_at || meta.submittedAt || null,
      };
    });

    // 2) Merge structured app_feature_feedbacks + APP_FEEDBACK ledger rows
    const seenFeedbackKeys = new Set<string>();
    const feedback: Array<{
      id: string;
      userName: string;
      userEmail: string;
      userRole: string;
      category: string;
      rating: number | null;
      message: string;
      area: string;
      source: string;
      createdAt: string | null;
    }> = [];

    for (const row of feedbackRes.data || []) {
      const message = String(row.feedback_text || '').trim();
      const userName = String(row.user_name || 'Anonymous');
      const createdAt = row.created_at || null;
      const key = `${userName.toLowerCase()}|${message.slice(0, 80).toLowerCase()}`;
      if (message) seenFeedbackKeys.add(key);
      feedback.push({
        id: String(row.id),
        userName,
        userEmail: String(row.user_email || ''),
        userRole: String(row.user_role || 'GUEST').toUpperCase(),
        category: String(row.feature_category || 'GENERAL').toUpperCase(),
        rating: row.rating ? Number(row.rating) : null,
        message,
        area: String(row.area || row.city || ''),
        source: 'structured',
        createdAt,
      });
    }

    for (const row of feedbackLedgerRes.data || []) {
      const d = safeParseDetails(row.details);
      const message = String(d.message || '').trim();
      if (!message) continue;
      const userName = String(d.userName || 'Anonymous');
      const key = `${userName.toLowerCase()}|${message.slice(0, 80).toLowerCase()}`;
      if (seenFeedbackKeys.has(key)) continue;
      seenFeedbackKeys.add(key);
      feedback.push({
        id: String(row.id),
        userName,
        userEmail: String(d.userEmail || ''),
        userRole: String(d.userRole || 'GUEST').toUpperCase(),
        category: String(d.category || 'GENERAL').toUpperCase(),
        rating: d.rating ? Number(d.rating) : null,
        message,
        area: '',
        source: 'ledger',
        createdAt: String(d.submittedAt || row.created_at || '') || null,
      });
    }

    feedback.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    // 3) Merge contact_submissions + CONTACT_MESSAGE ledger fallback
    const seenContactKeys = new Set<string>();
    const contacts: Array<{
      id: string;
      name: string;
      email: string;
      subject: string;
      message: string;
      source: string;
      createdAt: string | null;
    }> = [];

    for (const row of contactsRes.data || []) {
      const email = String(row.email || '');
      const subject = String(row.subject || '');
      const key = `${email.toLowerCase()}|${subject.slice(0, 60).toLowerCase()}`;
      seenContactKeys.add(key);
      contacts.push({
        id: String(row.id || `c-${Math.random().toString(36).slice(2, 8)}`),
        name: String(row.name || 'Visitor'),
        email,
        subject,
        message: String(row.message || ''),
        source: 'contact_submissions',
        createdAt: row.created_at || null,
      });
    }

    for (const row of contactLedgerRes.data || []) {
      const d = safeParseDetails(row.details);
      const email = String(d.email || '');
      const subject = String(d.subject || '');
      const key = `${email.toLowerCase()}|${subject.slice(0, 60).toLowerCase()}`;
      if (seenContactKeys.has(key)) continue;
      seenContactKeys.add(key);
      contacts.push({
        id: String(row.id),
        name: String(d.name || 'Visitor'),
        email,
        subject,
        message: String(d.message || ''),
        source: 'ledger',
        createdAt: row.created_at || null,
      });
    }

    contacts.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    // 4) Guest CRM leads
    const guestLeads = (guestLeadsRes.data || []).map((row) => ({
      id: String(row.id),
      visitorId: String(row.visitor_id || ''),
      fullName: String(row.full_name || 'Visitor'),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      areaOfInterest: String(row.area_of_interest || ''),
      sourceAction: String(row.source_action || ''),
      targetPgName: String(row.target_pg_name || ''),
      notes: row.notes ? String(row.notes) : '',
      lastActiveAt: row.last_active_at || row.first_seen_at || null,
    }));

    // 5) Deduplicate mirrored public assistant chats by sessionId (latest turn wins)
    const chatBySession = new Map<string, {
      sessionId: string;
      visitorName: string;
      visitorEmail: string;
      visitorPhone: string;
      intent: string;
      city: string;
      pageUrl: string;
      lastUserMessage: string;
      lastReply: string;
      notes: string;
      updatedAt: string | null;
    }>();

    for (const row of publicChatLedgerRes.data || []) {
      const sid = String(row.entity_id || row.id);
      if (chatBySession.has(sid)) continue;
      const d = safeParseDetails(row.details);
      const captured = (d.captured as Record<string, unknown> | undefined) || {};
      chatBySession.set(sid, {
        sessionId: sid,
        visitorName: String(captured.name || ''),
        visitorEmail: String(captured.email || ''),
        visitorPhone: String(captured.phone || ''),
        intent: String(captured.intent || 'UNKNOWN'),
        city: String(captured.city || ''),
        pageUrl: String(d.pageUrl || ''),
        lastUserMessage: String(d.userMessage || ''),
        lastReply: String(d.assistantReply || ''),
        notes: String(captured.notes || ''),
        updatedAt: String(d.updatedAt || row.created_at || '') || null,
      });
    }

    const publicChats = Array.from(chatBySession.values());

    return NextResponse.json({
      success: true,
      offers,
      feedback,
      contacts,
      guestLeads,
      publicChats,
      counts: {
        offers: offers.length,
        offersNew: offers.filter((o) => o.status === 'NEW_APPLICATION').length,
        feedback: feedback.length,
        feedbackTenants: feedback.filter((f) => f.userRole === 'TENANT').length,
        feedbackOwners: feedback.filter((f) => f.userRole === 'PG_OWNER' || f.userRole === 'OWNER').length,
        contacts: contacts.length,
        guestLeads: guestLeads.length,
        publicChats: publicChats.length,
      },
    });
  } catch (error) {
    console.error('GET /api/admin/submissions error:', error);
    return NextResponse.json({ error: 'Failed to load submissions' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim().toUpperCase();

    if (!id || !OFFER_STATUSES.has(status)) {
      return NextResponse.json(
        { error: 'Valid offer id and status are required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('owner_activation_leads')
      .update({ status })
      .eq('id', id)
      .select('id, status')
      .single();

    if (error) {
      console.error('PATCH /api/admin/submissions error:', error.message);
      return NextResponse.json({ error: 'Failed to update status' }, { status: 500 });
    }

    return NextResponse.json({ success: true, updated: data });
  } catch (error) {
    console.error('PATCH /api/admin/submissions error:', error);
    return NextResponse.json({ error: 'Failed to update status' }, { status: 500 });
  }
}
