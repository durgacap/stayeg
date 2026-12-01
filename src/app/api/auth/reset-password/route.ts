/**
 * POST /api/auth/reset-password
 *
 * Two paths:
 *
 * 1) NEW (primary): { email, otp, newPassword }
 *    Verifies the 6-digit recovery code emailed by /api/auth/forgot-password
 *    (Supabase Auth recovery), then sets the new password for real in
 *    Supabase Auth.
 *
 * 2) LEGACY: { token, newPassword } — JWT reset token from older flows.
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { normalizeEmail, verifyEmailOTP } from '@/lib/otp-pool';
import { verifyRecoveryOTP, verifyAuthOTP, findAuthUserByEmail, changeAuthPassword, saveUserCredentials, setAuthPassword } from '@/lib/supabase-auth';

function passwordProblem(newPassword: string): string | null {
  if (!newPassword || newPassword.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (!/[A-Za-z]/.test(newPassword)) {
    return 'Password must contain at least one letter';
  }
  if (!/[0-9]/.test(newPassword)) {
    return 'Password must contain at least one number';
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newPassword = String(body.newPassword || body.password || '');
    const problem = passwordProblem(newPassword);
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 400 });
    }

    /* ── Path 1: email + recovery OTP ── */
    if (body.email && body.otp) {
      const email = normalizeEmail(String(body.email));
      const otp = String(body.otp).trim();

      // 1) REAL Supabase recovery-code check first…
      let v = await verifyRecoveryOTP(email, otp);
      // 2) …then the real email-OTP check (same code channel as signup)…
      if (!v.ok) v = await verifyAuthOTP(email, otp);
      // 3) …finally the in-app gate (used when email delivery was rate-limited)
      if (!v.ok) {
        const fb = await verifyEmailOTP(email, otp);
        if (!fb.ok) {
          return NextResponse.json(
            { error: 'Invalid or expired reset code. Request a new one.' },
            { status: 401 }
          );
        }
      }

      // Find the auth account and set the new password for REAL
      const authUser = await findAuthUserByEmail(email);
      if (!authUser) {
        // Claim-created owners (fast-track PG claim) have no GoTrue auth
        // account. The verified reset code proves inbox control, so provision
        // the auth account here instead of dead-ending the reset flow.
        const { data: appUser } = await supabase
          .from('users')
          .select('id')
          .eq('email', email)
          .limit(1);
        if (!appUser?.[0]) {
          return NextResponse.json(
            { error: 'No account found for this email. Please sign up first.' },
            { status: 404 }
          );
        }
        const provisioned = await setAuthPassword(email, newPassword);
        if (!provisioned.ok) {
          return NextResponse.json(
            { error: 'Could not reset the password right now. Please try again.' },
            { status: 500 }
          );
        }
        const { saveUserCredentials } = await import('@/lib/supabase-auth');
        await saveUserCredentials(appUser[0].id, { authUserId: provisioned.data.authUserId, email }).catch(() => null);
        return NextResponse.json({
          success: true,
          message: 'Password has been set successfully. You can now log in with your User ID and new password.',
        });
      }

      const upd = await changeAuthPassword(authUser.id, newPassword);
      if (!upd.ok) {
        return NextResponse.json({ error: 'Could not update the password. Please try again.' }, { status: 500 });
      }

      // Keep the ledger in sync (username lookup for login)
      const { data: appUsers } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .limit(1);
      if (appUsers?.[0]) {
        const { getUserCredentials } = await import('@/lib/supabase-auth');
        const creds = await getUserCredentials(appUsers[0].id);
        await saveUserCredentials(appUsers[0].id, {
          ...(creds || {}),
          authUserId: authUser.id,
          email,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Password has been reset successfully. You can now log in with your User ID and new password.',
      });
    }

    /* ── Path 2: legacy JWT reset token ── */
    const token = body.token;
    if (!token) {
      return NextResponse.json(
        { error: 'Email with reset code, or a reset token, is required' },
        { status: 400 }
      );
    }

    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired reset token' }, { status: 401 });
    }

    const authUser = await findAuthUserByEmail(String(payload.email || ''));
    if (!authUser) {
      return NextResponse.json({ error: 'No password account found for this user' }, { status: 404 });
    }

    const upd = await changeAuthPassword(authUser.id, newPassword);
    if (!upd.ok) {
      return NextResponse.json({ error: 'Failed to reset password' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Password has been reset successfully',
    });
  } catch (error) {
    console.error('POST /api/auth/reset-password error:', error);
    return NextResponse.json({ error: 'Failed to reset password' }, { status: 500 });
  }
}
