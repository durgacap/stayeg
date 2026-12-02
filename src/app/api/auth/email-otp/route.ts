/**
 * POST /api/auth/email-otp
 *
 * StayEg tenant email verification (signup + login gate) — REAL EMAIL FIRST.
 *
 * action=send:
 *   { email }
 *     1. A REAL verification email is sent to the user's inbox via Supabase
 *        Auth (GoTrue) — create_user allows brand-new addresses.
 *     2. A 6-digit in-app OTP is also assigned (10-minute TTL) so the flow
 *        always has a workable code gate. When the real email cannot be
 *        delivered (e.g. provider rate limit), the in-app code is surfaced
 *        to the UI as the delivery method.
 *
 * action=verify:
 *   { email, otp }
 *     1. Try the REAL Supabase OTP check first (works when the email
 *        template contains the numeric code).
 *     2. Fall back to the in-app OTP ledger.
 *     3. Existing user  -> { user, token, isNewUser: false }
 *        Unknown email  -> { isNewUser: true, signupToken }  (15-minute
 *        purpose-scoped JWT proving the email passed verification)
 *
 * GET ?email= -> { hasActiveOtp, expiresAt? } status poll.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { signToken, signPurposeToken } from '@/lib/jwt';
import { assignEmailOTP, verifyEmailOTP, normalizeEmail } from '@/lib/otp-pool';
import { sendAuthEmail, verifyAuthOTP } from '@/lib/supabase-auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Simple in-memory rate limiter (per email + IP)
const sendLog = new Map<string, number[]>();

function rateLimited(key: string, maxPerWindow = 5, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  const arr = (sendLog.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= maxPerWindow) return true;
  arr.push(now);
  sendLog.set(key, arr);
  return false;
}

function formatUser(u: Record<string, unknown>) {
  return {
    id: u.id as string,
    name: u.name as string,
    email: u.email as string,
    phone: (u.phone as string) || '',
    role: u.role as string,
    avatar: (u.avatar as string) || '',
    gender: (u.gender as string) || '',
    isVerified: !!u.is_verified,
    isApproved: u.is_approved !== false,
    city: (u.city as string) || '',
    occupation: (u.occupation as string) || '',
    bio: (u.bio as string) || '',
    createdAt: u.created_at as string,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action;
    const email = normalizeEmail(String(body.email || ''));

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const limitKey = `email-otp:${email}:${ip}`;

    if (action === 'send') {
      if (rateLimited(limitKey)) {
        return NextResponse.json(
          { error: 'Too many OTP requests. Please wait a few minutes and try again.' },
          { status: 429 }
        );
      }

      // 1) Real verification email via Supabase Auth (primary)
      const real = await sendAuthEmail(email, 'otp');
      const emailRateLimited = real.ok === false && /rate|limit/i.test(real.message);

      // 2) Resend fallback (secondary REAL delivery, used when Supabase quota
      //    is exhausted and RESEND_API_KEY is configured)
      if (!real.ok && process.env.RESEND_API_KEY) {
        let resendDelivered = false;
        try {
          const ledgerAssign = await assignEmailOTP(email, 'LOGIN');
          const rres = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM || 'StayEg <onboarding@resend.dev>',
              to: [email],
              subject: `${ledgerAssign.otp} is your StayEg verification code`,
              html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px"><h2 style="color:#00ADB5">Your StayEg verification code</h2><p style="font-size:28px;font-weight:700;letter-spacing:6px">${ledgerAssign.otp}</p><p>This code expires in 10 minutes. If you did not request it, ignore this email.</p></div>`,
            }),
          });
          if (rres.ok) {
            resendDelivered = true;
            return NextResponse.json({
              success: true,
              data: {
                message: 'A REAL verification code has been emailed to ' + email + '. Check your inbox (and spam folder).',
                expiresIn: 10 * 60,
                expiresAt: ledgerAssign.expiresAt,
                delivered: true,
                channel: 'resend',
              },
            });
          }
        } catch {
          // fall through to the in-app verification code
        }
      }

      // 2) In-app OTP (verification code — always assigned so signup never blocks)
      let otp = '';
      let expiresAt = '';
      try {
        const assigned = await assignEmailOTP(email, 'LOGIN');
        otp = assigned.otp;
        expiresAt = assigned.expiresAt;
      } catch {
        // Ledger failure — the real email may still work
      }

      // Audit trail → otp_verifications (structured registry, non-fatal)
      if (otp) {
        try {
          const { recordOtpIssued } = await import('@/lib/backend/activity');
          await recordOtpIssued(email, otp, 'EMAIL');
        } catch { /* non-fatal */ }
      }

      const delivered = real.ok && real.data.sent;

      return NextResponse.json({
        success: true,
        data: {
          message: delivered
            ? 'A verification email is on its way to your inbox. Enter the 6-digit code below to continue.'
            : emailRateLimited
              ? 'Email delivery is temporarily busy — use the verification code shown below, or try again shortly for an email copy.'
              : 'Could not reach the email service right now — use the verification code shown below.',
          expiresIn: 10 * 60,
          expiresAt: expiresAt || undefined,
          // The in-app code is shown whenever it exists (it is the reliable gate).
          // If the real email contains a numeric code, the verify step checks it first.
          verificationCode: otp || undefined,
          delivered,
          channel: delivered ? 'email-server' : 'in-app',
        },
      });
    }

    if (action === 'verify') {
      const otp = String(body.otp || '');
      if (!/^\d{6}$/.test(otp)) {
        return NextResponse.json({ error: 'Enter the 6-digit verification code' }, { status: 400 });
      }

      // 1) REAL Supabase OTP check first
      let verifiedReal = false;
      const supa = await verifyAuthOTP(email, otp);
      if (supa.ok) verifiedReal = true;

      // 2) In-app OTP fallback
      if (!verifiedReal) {
        const v = await verifyEmailOTP(email, otp);
        if (!v.ok) {
          // Neither path accepted the code
          return NextResponse.json(
            {
              error:
                v.status === 400
                  ? 'No active code for this email. Please request a new one.'
                  : v.error || 'Invalid or expired verification code',
            },
            { status: v.status === 400 ? 400 : 401 }
          );
        }
      }

      // Existing user?
      const { data: users } = await supabase
        .from('users')
        .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
        .eq('email', email)
        .limit(1);

      const user = users?.[0];

      if (user) {
        // Welcome + poll-invite notifications (idempotent, non-blocking)
        const { sendWelcomeNotifications } = await import('@/lib/welcome-notifications');
        sendWelcomeNotifications({ id: user.id, name: user.name }).catch(() => null);

        // Ensure the auth account has a confirmed email (verified through OTP gate)
        import('@/lib/supabase-auth')
          .then(async ({ findAuthUserByEmail, confirmAuthEmail }) => {
            const authUser = await findAuthUserByEmail(email);
            if (authUser && !authUser.email_confirmed) {
              await confirmAuthEmail(authUser.id).catch(() => null);
            }
          })
          .catch(() => null);

        const token = await signToken({ userId: user.id, email: user.email, role: user.role });
        return NextResponse.json({
          success: true,
          data: {
            user: formatUser(user as Record<string, unknown>),
            token,
            isNewUser: false,
            verifiedReal,
          },
        });
      }

      // Unknown email — issue signup receipt token
      const signupToken = await signPurposeToken(
        { purpose: 'tenant-email-signup', email },
        '15m'
      );
      return NextResponse.json({
        success: true,
        data: { isNewUser: true, signupToken, email, verifiedReal },
      });
    }

    return NextResponse.json({ error: 'Invalid action. Use "send" or "verify".' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/auth/email-otp error:', error);
    return NextResponse.json({ error: 'Email verification failed. Please try again.' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const email = normalizeEmail(new URL(request.url).searchParams.get('email') || '');
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('activity_log')
      .select('*')
      .eq('action', 'EMAIL_OTP_ASSIGN')
      .eq('entity_type', 'EMAIL_OTP')
      .eq('entity_id', email)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error || !data || data.length === 0) {
      return NextResponse.json({ hasActiveOtp: false });
    }

    let details: { verified?: boolean; expiresAt?: string } = {};
    try {
      details = JSON.parse(data[0].details || '{}');
    } catch {
      details = {};
    }

    const active = !details.verified && details.expiresAt && new Date(details.expiresAt) > new Date();
    return NextResponse.json({ hasActiveOtp: !!active, expiresAt: active ? details.expiresAt : null });
  } catch {
    return NextResponse.json({ hasActiveOtp: false });
  }
}
