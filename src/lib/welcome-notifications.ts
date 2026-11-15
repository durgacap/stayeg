/**
 * StayEg — Welcome notifications (idempotent)
 * ===========================================
 * When a user logs in (phone-OTP or email-OTP), StayEg greets them with:
 *   1. A welcome notification (first login only)
 *   2. A "share your thoughts" invite linking the active feature polls and
 *      the feedback form — so users can respond to upcoming plans
 *      (community building, payment gateway, app updates).
 *
 * Stored via the activity_log ledger; each kind is inserted at most once per
 * user per month.
 */

import { hasRecentNotification, notifyUser } from '@/lib/user-notifications';

const WELCOME_KIND = 'WELCOME';
const POLLS_KIND = 'POLL_INVITE';

/** Fire-and-forget welcome notifications. Never throws. */
export async function sendWelcomeNotifications(user: { id: string; name?: string | null }): Promise<void> {
  try {
    if (!user?.id) return;
    const name = user.name || 'there';

    if (!(await hasRecentNotification(user.id, WELCOME_KIND))) {
      await notifyUser(
        user.id,
        'Welcome to StayEg 👋',
        `Hi ${name}! Explore 2400+ PGs across Bangalore, show interest in the ones you like, and our team will help you connect after owner verification. Complete your profile & KYC for a faster move-in.`,
        'INFO',
        { kind: WELCOME_KIND }
      );
    }

    if (!(await hasRecentNotification(user.id, POLLS_KIND))) {
      await notifyUser(
        user.id,
        'Help shape StayEg — vote on what we build next',
        'We are planning community features, rent-payment benefits and app updates. Share your response in "What\'s Next" polls and the Feedback form — your answers directly decide our roadmap.',
        'INFO',
        { kind: POLLS_KIND }
      );
    }
  } catch (e) {
    // Non-fatal — welcome notifications must never block login
    console.error('sendWelcomeNotifications failed (non-fatal):', e);
  }
}
