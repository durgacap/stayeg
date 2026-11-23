// ================================================================
// NOTIFICATION PREFERENCES API — Get/Set user notification prefs
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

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

// In-memory preference store (keyed by userId)
const preferenceStore = new Map<string, NotificationPref>();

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

    const prefs = preferenceStore.get(userId) || getDefaultPrefs();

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

    if (!preferences || typeof preferences !== 'object') {
      return NextResponse.json(
        { success: false, error: 'preferences must be an object' },
        { status: 400 },
      );
    }

    // Merge with existing defaults (only allow known keys)
    const current = preferenceStore.get(userId) || getDefaultPrefs();
    const updated = { ...current };

    for (const [key, value] of Object.entries(preferences)) {
      if (key in getDefaultPrefs() && typeof value === 'boolean') {
        updated[key] = value;
      }
    }

    preferenceStore.set(userId, updated);

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    console.error('PUT /api/notifications/preferences error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 },
    );
  }
}
