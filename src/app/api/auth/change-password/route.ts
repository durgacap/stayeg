/**
 * POST /api/auth/change-password
 *
 * Change password for an authenticated user (in-session).
 * Current password is verified via Supabase Auth (REAL check) and the new
 * password is stored in Supabase Auth — never in app tables.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { signInWithPassword, changeAuthPassword, validatePassword, getUserCredentials, findAuthUserByEmail } from '@/lib/supabase-auth';

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json().catch(() => ({}));
    const { currentPassword, newPassword } = body;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Current password and new password are required' },
        { status: 400 }
      );
    }

    const pCheck = validatePassword(String(newPassword));
    if (!pCheck.ok) {
      return NextResponse.json({ error: pCheck.message }, { status: 400 });
    }

    const email = String(authResult.user.email || '').toLowerCase();

    // REAL current-password verification via Supabase Auth
    const check = await signInWithPassword(email, String(currentPassword));
    if (!check.ok) {
      return NextResponse.json(
        { error: check.code === 'invalid_credentials' ? 'Current password is incorrect' : check.message },
        { status: 401 }
      );
    }

    // Resolve the GoTrue user id (from the verified session or the ledger)
    let authUserId = check.data.authUserId;
    if (!authUserId) {
      const creds = await getUserCredentials(String(authResult.user.id));
      authUserId = creds?.authUserId || (await findAuthUserByEmail(email))?.id || '';
    }
    if (!authUserId) {
      return NextResponse.json(
        { error: 'Password service unavailable for this account. Please use "Forgot password".', code: 'NO_AUTH_ACCOUNT' },
        { status: 400 }
      );
    }

    const updated = await changeAuthPassword(authUserId, String(newPassword));
    if (!updated.ok) {
      console.error('change-password error:', updated.code, updated.message);
      return NextResponse.json({ error: 'Could not update your password. Please try again.' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('POST /api/auth/change-password error:', error);
    return NextResponse.json({ error: 'Failed to change password' }, { status: 500 });
  }
}
