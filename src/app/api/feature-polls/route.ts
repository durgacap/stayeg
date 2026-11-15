/**
 * GET  /api/feature-polls — active polls about upcoming StayEg features
 * POST /api/feature-polls — submit a poll response (JWT required)
 *
 * StayEg asks its users about future updates — community building, payment
 * gateway benefits, app updates — so the product team can prioritise what
 * members actually want. Poll definitions auto-seed on first read and are
 * stored in the activity_log ledger:
 *   entity_type=FEATURE_POLL   entity_id=<poll-id>   details={title,...,options[]}
 *   entity_type=POLL_RESPONSE  entity_id=<poll-id>   details={userId,optionId,comment}
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { ledgerFetch, ledgerInsert, ledgerUpdateDetails } from '@/lib/directory-ledger';
import { notifyUser } from '@/lib/user-notifications';

export interface PollOption {
  id: string;
  label: string;
  votes?: number;
}

export interface FeaturePoll {
  id: string;
  title: string;
  description: string;
  category: string;
  emoji: string;
  options: PollOption[];
  active: boolean;
  closesAt: string | null;
  totalResponses: number;
  myResponse?: { optionId: string; comment: string; at: string } | null;
}

// ---------------------------------------------------------------------------
// Auto-seed: the 3 launch polls (community / payments / app updates)
// ---------------------------------------------------------------------------

const SEED_POLLS = [
  {
    id: 'poll-community-building',
    title: 'Community building inside StayEg',
    description: 'We are planning an in-app community for StayEg members. Which would help you most?',
    category: 'COMMUNITY',
    emoji: '🤝',
    options: [
      { id: 'opt-roommates', label: 'Find roommates & flatmates nearby' },
      { id: 'opt-city-groups', label: 'City / area groups (events, meetups)' },
      { id: 'opt-reviews-forum', label: 'Ask & answer forum about PGs and areas' },
      { id: 'opt-referral', label: 'Refer-a-friend rewards' },
    ],
  },
  {
    id: 'poll-payment-gateway',
    title: 'Payment gateway & rent benefits',
    description: 'StayEg is adding digital rent payments. Which benefit matters most to you?',
    category: 'PAYMENTS',
    emoji: '💳',
    options: [
      { id: 'opt-upi', label: 'One-click UPI rent payment with auto-receipts' },
      { id: 'opt-rent-split', label: 'Split rent with roommates' },
      { id: 'opt-cashback', label: 'Cashback / rewards on on-time rent' },
      { id: 'opt-deposit-protection', label: 'Secure digital security-deposit handling' },
    ],
  },
  {
    id: 'poll-app-updates',
    title: 'What should StayEg build next?',
    description: 'Vote for the app update you want us to ship first.',
    category: 'APP_UPDATES',
    emoji: '🚀',
    options: [
      { id: 'opt-instant-booking', label: 'Instant online booking & move-in' },
      { id: 'opt-short-stays', label: 'Short stays / hourly & weekly rentals' },
      { id: 'opt-services', label: 'Home services (cleaning, laundry, food tiffin)' },
      { id: 'opt-complaint-tracking', label: 'Faster complaint tracking & resolution' },
    ],
  },
] as const;

async function ensurePollsSeeded(): Promise<void> {
  const existing = await ledgerFetch('FEATURE_POLL', { limit: 50 });
  if (existing.length > 0) return;
  const closesAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  for (const poll of SEED_POLLS) {
    await ledgerInsert('FEATURE_POLL', poll.id, {
      title: poll.title,
      description: poll.description,
      category: poll.category,
      emoji: poll.emoji,
      options: poll.options,
      active: true,
      closesAt,
      seededAt: new Date().toISOString(),
    });
  }
}

export async function GET(request: NextRequest) {
  try {
    await ensurePollsSeeded();

    const [polls, responses] = await Promise.all([
      ledgerFetch('FEATURE_POLL', { limit: 50, newestFirst: false }),
      ledgerFetch('POLL_RESPONSE', { limit: 2000 }),
    ]);

    // Optional viewer context
    let userId: string | null = null;
    const auth = await requireSession(request).catch(() => ({ user: null }) as never);
    const user = (auth as { user?: { id?: string } | null }).user || null;
    if (user?.id) userId = user.id;

    const out: FeaturePoll[] = polls.map((p) => {
      const respRows = responses.filter((r) => r.entity_id === p.entity_id || r.entity_id === p.id);
      const counts: Record<string, number> = {};
      for (const r of respRows) {
        const opt = String(r.details.optionId || '');
        if (opt) counts[opt] = (counts[opt] || 0) + 1;
      }
      const mine = userId ? respRows.find((r) => r.details.userId === userId) : undefined;
      return {
        id: String(p.details.pollId || p.entity_id),
        title: String(p.details.title || 'Poll'),
        description: String(p.details.description || ''),
        category: String(p.details.category || 'APP_UPDATES'),
        emoji: String(p.details.emoji || '📋'),
        options: ((p.details.options as PollOption[]) || []).map((o) => ({ ...o, votes: counts[o.id] || 0 })),
        active: p.details.active !== false,
        closesAt: (p.details.closesAt as string) || null,
        totalResponses: respRows.length,
        myResponse: mine ? { optionId: String(mine.details.optionId), comment: String(mine.details.comment || ''), at: mine.created_at } : null,
      };
    });

    return NextResponse.json({ polls: out });
  } catch (error) {
    console.error('GET /api/feature-polls error:', error);
    return NextResponse.json({ error: 'Failed to load polls' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth && auth.error) return auth.error;
  const user = (auth as { user: { id: string } }).user;
  if (!user?.id) return NextResponse.json({ error: 'Please login to vote' }, { status: 401 });

  try {
    const body = (await request.json()) as { pollId?: string; optionId?: string; comment?: string };
    const pollId = (body.pollId || '').trim();
    const optionId = (body.optionId || '').trim();
    const comment = (body.comment || '').trim().slice(0, 500);
    if (!pollId || !optionId) return NextResponse.json({ error: 'pollId and optionId are required' }, { status: 400 });

    // Validate poll + option
    const polls = await ledgerFetch('FEATURE_POLL', { limit: 50 });
    const poll = polls.find((p) => p.id === pollId || p.entity_id === pollId);
    if (!poll) return NextResponse.json({ error: 'Poll not found' }, { status: 404 });
    const options = (poll.details.options as PollOption[]) || [];
    if (!options.some((o) => o.id === optionId)) return NextResponse.json({ error: 'Invalid option' }, { status: 400 });

    // One response per user per poll — update existing
    const existing = await ledgerFetch('POLL_RESPONSE', { entityId: pollId, userId: user.id, limit: 5 });
    if (existing.length > 0) {
      await ledgerUpdateDetails(existing[0].id, { optionId, comment, updatedAt: new Date().toISOString() });
      return NextResponse.json({ ok: true, responseId: existing[0].id, updated: true });
    }

    const inserted = await ledgerInsert('POLL_RESPONSE', pollId, {
      userId: user.id,
      optionId,
      comment,
      submittedAt: new Date().toISOString(),
    });
    if (!inserted) return NextResponse.json({ error: 'Failed to record vote' }, { status: 500 });

    // Notification receipt
    await notifyUser(
      user.id,
      'Vote recorded — thank you!',
      `Your response to "${poll.details.title}" helps shape StayEg. Watch this space for what we build next.`,
      'SUCCESS',
      { kind: 'POLL', pollId }
    );

    return NextResponse.json({ ok: true, responseId: inserted.id });
  } catch (error) {
    console.error('POST /api/feature-polls error:', error);
    return NextResponse.json({ error: 'Failed to record vote' }, { status: 500 });
  }
}
