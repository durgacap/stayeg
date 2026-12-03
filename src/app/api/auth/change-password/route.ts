/**
 * POST /api/auth/change-password
 *
 * Change password for an authenticated user (in-session).
 * Current password is verified via Supabase Auth (REAL check) and the new
 * password is stored in Supabase Auth — never in app tables.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { signInWithPassword, changeAuthPassword, validatePassword, getUserCredentials, findAuthUserByEmail, setAuthPassword } from '@/lib/supabase-auth';
import { supabaseAdmin, supabase } from '@/lib/supabase';

const db = supabaseAdmin || supabase;

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    const body = await request.json().catch(() => ({}));
    const { newPassword } = body;
    // Passwordless accounts (OTP-only users, claim-created owners) have no
    // current password — the Bearer session itself proves identity, so the
    // "current password" requirement is waived when none is provided.
    const currentPassword = body.currentPassword === undefined || body.currentPassword === null
      ? ''
      : String(body.currentPassword);

    if (!newPassword) {
      return NextResponse.json(
        { error: 'New password is required' },
        { status: 400 }
      );
    }

    const pCheck = validatePassword(String(newPassword));
    if (!pCheck.ok) {
      return NextResponse.json({ error: pCheck.message }, { status: 400 });
    }

    const email = String(authResult.user.email || '').toLowerCase();

    const hasAuthAccount = !!(await findAuthUserByEmail(email));

    if (!hasAuthAccount || !currentPassword) {
      // Claim-created owners / OTP-only users have NO GoTrue auth account (or
      // no password on it) yet — this request IS their first password setup.
      // The Bearer session already proves identity, so provisioning here is safe.
      const provisioned = await setAuthPassword(email, String(newPassword));
      if (provisioned.ok) {
        try {
          await db.from('users').update({ updated_at: new Date().toISOString() }).eq('id', authResult.user.id);
        } catch { /* non-fatal */ }
        return NextResponse.json({ success: true, message: 'Password set successfully. Use it next time you sign in.', isFirstSetup: true });
      }
      return NextResponse.json(
        { error: 'Could not set up your password right now. Please try again.', code: provisioned.code },
        { status: 500 }
      );
    }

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
