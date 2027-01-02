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
import { normalizeEmail } from '@/lib/otp-pool';
import { sendAuthEmail } from '@/lib/supabase-auth';
import { authRateLimit } from '@/lib/api-auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: NextRequest) {
  const rateLimitResponse = authRateLimit(request);
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email || ''));

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }

    // Check the account exists in the app without revealing existence to callers
    const { data: users } = await supabase
      .from('users')
      .select('id,name,email,role')
      .eq('email', email)
      .limit(1);

    const user = users?.[0];

    // Send a real recovery email via Supabase Auth when the account exists.
    // Never return fallback OTP codes in the HTTP response.
    if (user) {
      await sendAuthEmail(email, 'recovery');
    }

    return NextResponse.json({
      success: true,
      message: 'If an account exists for this email, a password reset code has been sent.',
      email,
      emailSent: true,
    });
  } catch (error) {
    console.error('POST /api/auth/forgot-password error:', error);
    return NextResponse.json({ error: 'Request failed. Please try again.' }, { status: 500 });
  }
}
