// ================================================================
// NOTIFICATION PREFERENCES API — Get/Set user notification prefs
// PERSISTENT: stored in the activity_log ledger
// (entity_type='USER_NOTIFICATION_PREF', entity_id=userId) so settings
// survive restarts and work on serverless. An in-memory copy is used
// only as a short-lived cache.
// SECURITY: a user can only read/write their OWN preferences unless
// the session user is an ADMIN (previously any session could change
// another user's prefs — fixed).
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { opsList, opsInsert, opsReplaceDetails } from '@/lib/pg-ops';

const VALID_TYPES = [
  'RENT_DUE',
  'PAYMENT_REMINDER',
  'BOOKING_UPDATE',
  'COMPLAINT_UPDATE',
  'WELCOME',
  'GENERAL',
  'MASS_MESSAGE',
  'MAINTENANCE',
] as const;

type NotificationPref = Record<string, boolean>;

// In-memory cache (performance only — ledger is authoritative)
const preferenceCache = new Map<string, NotificationPref>();

// Default preferences — all enabled
function getDefaultPrefs(): NotificationPref {
  const prefs: NotificationPref = {};
  for (const type of VALID_TYPES) {
    prefs[type] = true;
  }
  prefs.whatsapp = true;
  prefs.in_app = true;
  return prefs;
}

async function readPrefs(userId: string): Promise<NotificationPref> {
  const cached = preferenceCache.get(userId);
  if (cached) return cached;
  try {
    const rows = await opsList('USER_NOTIFICATION_PREF', { ownerId: userId, entityId: userId, limit: 1 });
    if (rows[0]?.details && typeof rows[0].details === 'object') {
      const merged = { ...getDefaultPrefs(), ...rows[0].details };
      preferenceCache.set(userId, merged);
      return merged;
    }
  } catch (e) {
    console.warn('readPrefs ledger read failed (using defaults):', e instanceof Error ? e.message : e);
  }
  return getDefaultPrefs();
}

async function writePrefs(userId: string, prefs: NotificationPref): Promise<boolean> {
  try {
    const rows = await opsList('USER_NOTIFICATION_PREF', { ownerId: userId, entityId: userId, limit: 1 });
    if (rows[0]) {
      await opsReplaceDetails(rows[0].id, userId, prefs);
    } else {
      await opsInsert('USER_NOTIFICATION_PREF', userId, userId, null, prefs);
    }
    preferenceCache.set(userId, prefs);
    return true;
  } catch (e) {
    console.error('writePrefs ledger write failed:', e instanceof Error ? e.message : e);
    return false;
  }
}

// GET: Retrieve notification preferences for a user
export async function GET(request: NextRequest) {
  try {
    // SECURITY: preferences are per-user data — require a valid session JWT.
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId query parameter is required' },
        { status: 400 },
      );
    }

    // SECURITY: only your own preferences (admins may read others')
    if (userId !== authResult.user.id && authResult.user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'You can only view your own notification preferences' },
        { status: 403 },
      );
    }

    const prefs = await readPrefs(userId);

    return NextResponse.json({
      success: true,
      data: prefs,
    });
  } catch (error) {
    console.error('GET /api/notifications/preferences error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 },
    );
  }
}

// PUT: Update notification preferences for a user
export async function PUT(request: NextRequest) {
  try {
    // SECURITY: preferences are per-user data — require a valid session JWT.
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json();
    const { userId, preferences } = body as {
      userId: string;
      preferences: NotificationPref;
    };

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 },
      );
    }

    // SECURITY: only your own preferences (admins may manage others')
    if (userId !== authResult.user.id && authResult.user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'You can only update your own notification preferences' },
        { status: 403 },
      );
    }

    if (!preferences || typeof preferences !== 'object') {
      return NextResponse.json(
        { success: false, error: 'preferences must be an object' },
        { status: 400 },
      );
    }

    // Merge with existing defaults (only allow known keys)
    const current = await readPrefs(userId);
    const updated = { ...current };

    for (const [key, value] of Object.entries(preferences)) {
      if (key in getDefaultPrefs() && typeof value === 'boolean') {
        updated[key] = value;
      }
    }

    const ok = await writePrefs(userId, updated);

    return NextResponse.json({
      success: ok,
      data: updated,
      error: ok ? undefined : 'Could not persist preferences — please retry',
    });
  } catch (error) {
    console.error('PUT /api/notifications/preferences error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 },
    );
  }
}
