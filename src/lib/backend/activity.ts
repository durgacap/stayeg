/**
 * StayEg — User Activity, Guest Leads & OTP Registry (structured backend)
 * =======================================================================
 * Writes to the purpose-built Supabase tables that back the analytics and
 * CRM views (`v_user_journey_360`, `v_pg_owner_dashboard`):
 *
 *   - `user_activity_telemetry`  : every meaningful action a user takes
 *   - `guest_visitor_leads`      : CRM for guests browsing without an account
 *   - `otp_verifications`        : audit trail for every OTP issued/verified
 *
 * All helpers fail SOFT: analytics/CRM writes must never break the primary
 * user flow, so errors are logged and the caller continues.
 */

import { supabase, isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export function safeId(prefix: string, source?: string | null): string {
  const rnd =
    typeof globalThis.crypto !== 'undefined' && 'randomUUID' in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  if (!source) return `${prefix}-${rnd}`;
  const clean = source.toLowerCase().replace(/[^a-z0-9._@-]/g, '').slice(0, 72);
  return clean ? `${prefix}-${clean}` : `${prefix}-${rnd}`;
}

export function normalizePhone10(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

// ---------------------------------------------------------------------------
// 1) user_activity_telemetry
// ---------------------------------------------------------------------------

export interface TelemetryEvent {
  userId: string;          // authenticated id OR `guest-<visitorId>`
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  userArea?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  actionType: string;      // VIEW_PG_DETAIL | SEARCH_PGS | SUBMIT_INTEREST | ...
  screenName?: string | null;
  targetPgId?: string | null;
  targetPgName?: string | null;
  details?: string | null;
}

/** Record a user-activity event. Soft-fails (never throws). */
export async function recordTelemetry(event: TelemetryEvent): Promise<boolean> {
  try {
    if (!event.userId || !event.actionType || !isSupabaseReady()) return false;
    const { error } = await supabase.from('user_activity_telemetry').insert({
      id: safeId('tel'),
      user_id: event.userId,
      user_name: event.userName || null,
      user_email: event.userEmail || null,
      user_phone: event.userPhone || null,
      user_area: event.userArea || null,
      latitude: event.latitude ?? null,
      longitude: event.longitude ?? null,
      action_type: String(event.actionType).slice(0, 60),
      screen_name: event.screenName || null,
      target_pg_id: event.targetPgId || null,
      target_pg_name: event.targetPgName || null,
      details: event.details ? String(event.details).slice(0, 500) : null,
    });
    if (error) {
      if (!isSupabaseNetworkError(error)) {
        console.error('recordTelemetry error:', error.message);
      }
      return false;
    }
    return true;
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.error('recordTelemetry failed:', e instanceof Error ? e.message : e);
    }
    return false;
  }
}

// ---------------------------------------------------------------------------
// 2) guest_visitor_leads
// ---------------------------------------------------------------------------

export interface GuestLeadInput {
  visitorId: string;               // stable per-browser id
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  areaOfInterest?: string | null;
  sourceAction: string;            // SEARCH | VIEW_PG | INTEREST | VISIT | SIGNUP_OTP ...
  targetPgId?: string | null;
  targetPgName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
}

/**
 * Upsert a guest visitor lead. Identity precedence for the row id:
 * phone → email → visitorId. Repeated activity refreshes `last_active_at`.
 */
export async function upsertGuestLead(input: GuestLeadInput): Promise<string | null> {
  try {
    if (!input.visitorId || !isSupabaseReady()) return null;
    const phone10 = normalizePhone10(input.phone || '');
    const leadId = phone10
      ? `lead-${phone10}`
      : input.email
        ? safeId('lead', input.email)
        : safeId('lead', input.visitorId);

    const row = {
      id: leadId,
      visitor_id: input.visitorId,
      full_name: input.fullName || 'Bengaluru Visitor',
      email: input.email || '',
      phone: phone10 || input.phone || '',
      area_of_interest: input.areaOfInterest || 'Bengaluru',
      source_action: String(input.sourceAction).slice(0, 40),
      target_pg_id: input.targetPgId || '',
      target_pg_name: input.targetPgName || '',
      latitude: input.latitude ?? 12.9352,
      longitude: input.longitude ?? 77.6245,
      notes: input.notes ? String(input.notes).slice(0, 400) : null,
    };

    // Upsert; on conflict refresh the activity timestamp + latest context
    const { error } = await supabase.from('guest_visitor_leads').upsert(
      {
        ...row,
        first_seen_at: new Date().toISOString(),
        last_active_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (!isSupabaseNetworkError(error)) {
        console.error('upsertGuestLead error:', error.message);
      }
      return null;
    }
    return leadId;
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.error('upsertGuestLead failed:', e instanceof Error ? e.message : e);
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// 3) otp_verifications
// ---------------------------------------------------------------------------

/** Record an issued OTP. Soft-fails. */
export async function recordOtpIssued(
  destination: string,
  otpCode: string,
  channel: string = 'SMS_OR_EMAIL'
): Promise<void> {
  try {
    if (!isSupabaseReady()) return;
    await supabase.from('otp_verifications').insert({
      id: safeId('otp'),
      destination: destination.slice(0, 120),
      otp_code: String(otpCode).slice(0, 10),
      delivery_channel: channel || 'SMS_OR_EMAIL',
      verified: false,
      issued_at: new Date().toISOString(),
    });
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.error('recordOtpIssued failed:', e instanceof Error ? e.message : e);
    }
  }
}

/** Mark the latest OTP for a destination as verified. Soft-fails. */
export async function markOtpVerified(destination: string): Promise<void> {
  try {
    if (!isSupabaseReady()) return;
    await supabase
      .from('otp_verifications')
      .update({ verified: true, verified_at: new Date().toISOString() })
      .eq('destination', destination.slice(0, 120))
      .eq('verified', false)
      .order('issued_at', { ascending: false })
      .limit(1);
  } catch (e) {
    if (!isSupabaseNetworkError(e)) {
      console.error('markOtpVerified failed:', e instanceof Error ? e.message : e);
    }
  }
}
