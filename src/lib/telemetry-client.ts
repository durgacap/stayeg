/**
 * StayEg — Client-side activity telemetry
 * ========================================
 * Lightweight fire-and-forget tracker feeding `user_activity_telemetry`
 * (via POST /api/telemetry) and the guest CRM (`guest_visitor_leads` via
 * POST /api/leads/guest). Never throws, never blocks the UI, dedupes
 * repeat events within a short window.
 *
 * Identity: authenticated users are resolved server-side from the JWT.
 * Guests are tracked with a stable per-browser `visitorId` in localStorage.
 */

const VISITOR_KEY = 'stayeg-visitor-id';

/** Stable anonymous visitor id (created on first use). */
export function getVisitorId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID().slice(0, 16)
          : `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

interface TelemetryPayload {
  actionType: string;
  screenName?: string;
  targetPgId?: string;
  targetPgName?: string;
  details?: string;
  userArea?: string;
}

// Dedupe: same action+target within 30s sends once
const recent = new Map<string, number>();
function shouldSend(actionType: string, target?: string): boolean {
  const key = `${actionType}:${target || ''}`;
  const now = Date.now();
  const last = recent.get(key) || 0;
  if (now - last < 30_000) return false;
  recent.set(key, now);
  // Keep the map small
  if (recent.size > 60) {
    const oldest = Array.from(recent.entries()).sort((a, b) => a[1] - b[1])[0];
    if (oldest) recent.delete(oldest[0]);
  }
  return true;
}

/** Fire-and-forget activity event. */
export function trackActivity(event: TelemetryPayload): void {
  if (typeof window === 'undefined') return;
  try {
    if (!shouldSend(event.actionType, event.targetPgId || event.screenName)) return;
    const token = localStorage.getItem('stayeg-jwt-token');
    fetch('/api/telemetry', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ ...event, visitorId: getVisitorId() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never break the UI
  }
}

/** Capture/refresh a guest lead in the CRM (phone/email when available). */
export function trackGuestLead(input: {
  sourceAction: string;
  fullName?: string;
  email?: string;
  phone?: string;
  areaOfInterest?: string;
  targetPgId?: string;
  targetPgName?: string;
  notes?: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    fetch('/api/leads/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, visitorId: getVisitorId() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never break the UI
  }
}
