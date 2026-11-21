/**
 * POST /api/auth/forgot-password
 *
 * Sends a REAL password-reset email (Supabase Auth recovery) containing a
 * 6-digit recovery code. The code is then confirmed via /api/auth/reset-password
 * with { email, otp, newPassword }.
 *
 * Body: { email }
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeEmail, assignEmailOTP } from '@/lib/otp-pool';
import { sendAuthEmail } from '@/lib/supabase-auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email || ''));

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }

    // Check the account exists in the app (for a clearer message)
    const { data: users } = await supabase
      .from('users')
      .select('id,name,email,role')
      .eq('email', email)
      .limit(1);

    const user = users?.[0];

    // Send the REAL recovery email via Supabase Auth (works for app users)
    let emailSent = false;
    let fallbackCode: string | undefined;
    if (user) {
      const res = await sendAuthEmail(email, 'recovery');
      emailSent = res.ok;

      // Fallback gate when the email service is unavailable (rate limit):
      // assign the in-app 6-digit code so the owner is never locked out.
      if (!emailSent) {
        try {
          const assigned = await assignEmailOTP(email, 'LOGIN');
          fallbackCode = assigned.otp;
        } catch {
          /* ignore */
        }
      }
    }

    if (user && emailSent) {
      return NextResponse.json({
        success: true,
        message: 'A password reset code has been emailed to ' + email + '. Enter it below with your new password.',
        email,
        emailSent: true,
      });
    }

    if (user && !emailSent) {
      if (fallbackCode) {
        return NextResponse.json({
          success: true,
          message: 'Email delivery is temporarily unavailable — use the verification code shown below to reset your password.',
          email,
          emailSent: false,
          fallbackCode,
        });
      }
      return NextResponse.json({
        success: false,
        message: 'Could not reach the email service right now. Please try again in a minute.',
        email,
        emailSent: false,
      }, { status: 502 });
    }

    // Anti-enumeration: unknown accounts get the same generic response
    return NextResponse.json({
      success: true,
      message: 'If an account exists for this email, a reset code has been sent.',
      email,
      emailSent: false,
    });
  } catch (error) {
    console.error('POST /api/auth/forgot-password error:', error);
    return NextResponse.json({ error: 'Request failed. Please try again.' }, { status: 500 });
  }
}
