/**
 * StayEg — Feature Lock registry
 * ===============================
 * The platform ships capabilities that are fully built but intentionally held
 * back from public release while they are polished. Locked features surface a
 * friendly "we're improving this" notice instead of being hidden entirely —
 * so users see the roadmap without hitting half-finished flows.
 *
 * Add a feature here to lock it; flip `status` to 'LIVE' (or remove it) when
 * it goes public. The UI reads this registry — no other wiring needed.
 */

export type LockStatus = 'LOCKED' | 'BETA' | 'LIVE';

export interface FeatureLock {
  key: string;
  label: string;
  icon: 'calendar' | 'wallet' | 'store' | 'message' | 'chart' | 'video' | 'bot' | 'smart';
  status: LockStatus;
  /** Short notice shown on locked cards */
  notice: string;
  /** Which surfaces show the lock: 'owner' | 'tenant' | 'both' */
  surface: 'owner' | 'tenant' | 'both';
}

export const FEATURE_LOCKS: FeatureLock[] = [
  {
    key: 'payments-gateway',
    label: 'Online Rent Payments',
    icon: 'wallet',
    status: 'LOCKED',
    notice: 'We are hardening the payment experience for a safe launch. Track rent digitally in the meantime — collection stays manual but fully recorded.',
    surface: 'both',
  },
  {
    key: 'pg-store',
    label: 'PG Store & Supplies',
    icon: 'store',
    status: 'LOCKED',
    notice: 'A marketplace for mattresses, mattresses covers, toiletries and bulk supplies for PG owners is being polished for launch.',
    surface: 'owner',
  },
  {
    key: 'tenant-services',
    label: 'Local Services Booking',
    icon: 'smart',
    status: 'LOCKED',
    notice: 'Laundry, food subscriptions and home services near your PG are being onboarded — launching area by area.',
    surface: 'tenant',
  },
  {
    key: 'video-tours',
    label: 'Video PG Tours',
    icon: 'video',
    status: 'LOCKED',
    notice: 'Owners will be able to attach walk-through videos to listings. Currently being tuned for mobile upload quality.',
    surface: 'both',
  },
  {
    key: 'ai-rent-insights',
    label: 'AI Rent Insights',
    icon: 'chart',
    status: 'BETA',
    notice: 'Available in early access — the assistant already answers rent summaries while deeper analytics are being improved.',
    surface: 'owner',
  },
  {
    key: 'roommate-matching',
    label: 'Roommate Matching',
    icon: 'message',
    status: 'LOCKED',
    notice: 'Smart roommate suggestions inside the community feed are under active development.',
    surface: 'tenant',
  },
];

export function locksForSurface(surface: 'owner' | 'tenant'): FeatureLock[] {
  return FEATURE_LOCKS.filter(
    (f) => f.surface === surface || f.surface === 'both'
  );
}
