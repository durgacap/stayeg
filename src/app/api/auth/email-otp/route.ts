/**
 * POST /api/auth/email-otp
 *
 * StayEg tenant email-OTP authentication (signup + login gate).
 *
 * action=send:
 *   { email }              -> assigns a 6-digit OTP valid for 10 minutes.
 *                             When no transactional email provider is configured
 *                             (no RESEND_API_KEY), the OTP is returned as
 *                             `demoOtp` so the UI can display it (demo inbox).
 *
 * action=verify:
 *   { email, otp }         -> existing user  : { user, token, isNewUser:false }
 *                          -> unknown email : { isNewUser:true, signupToken }
 *                             (signupToken is a 15-minute purpose-scoped JWT
 *                              proving the email owner completed OTP check)
 *
 * GET ?email= -> { hasActiveOtp, expiresAt? } status poll.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { signToken, signPurposeToken } from '@/lib/jwt';
import { assignEmailOTP, verifyEmailOTP, normalizeEmail } from '@/lib/otp-pool';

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

      const { otp, expiresAt } = await assignEmailOTP(email, 'LOGIN');

      // Try real delivery first (Resend), fall back to demo display
      let delivered = false;
      const resendKey = process.env.RESEND_API_KEY;
      if (resendKey) {
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: process.env.RESEND_FROM || 'StayEg <onboarding@resend.dev>',
              to: [email],
              subject: `${otp} is your StayEg verification code`,
              html: `<div style="font-family:sans-serif"><h2>Your StayEg verification code</h2><p style="font-size:28px;font-weight:700;letter-spacing:6px">${otp}</p><p>This code expires in 10 minutes. If you did not request it, ignore this email.</p></div>`,
            }),
          });
          delivered = res.ok;
        } catch {
          delivered = false;
        }
      }

      return NextResponse.json({
        success: true,
        data: {
          message: delivered
            ? 'Verification code sent to your email.'
            : 'Demo delivery: use the verification code shown below.',
          expiresIn: 10 * 60,
          expiresAt,
          demoOtp: delivered ? undefined : otp,
          delivered,
        },
      });
    }

    if (action === 'verify') {
      const otp = String(body.otp || '');
      if (!/^\d{6}$/.test(otp)) {
        return NextResponse.json({ error: 'Enter the 6-digit verification code' }, { status: 400 });
      }

      const v = await verifyEmailOTP(email, otp);
      if (!v.ok) {
        return NextResponse.json({ error: v.error }, { status: v.status || 401 });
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

        const token = await signToken({ userId: user.id, email: user.email, role: user.role });
        return NextResponse.json({
          success: true,
          data: { user: formatUser(user as Record<string, unknown>), token, isNewUser: false },
        });
      }

      // Unknown email — issue signup receipt token
      const signupToken = await signPurposeToken(
        { purpose: 'tenant-email-signup', email },
        '15m'
      );
      return NextResponse.json({
        success: true,
        data: { isNewUser: true, signupToken, email },
      });
    }

    return NextResponse.json({ error: 'Invalid action. Use "send" or "verify".' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/auth/email-otp error:', error);
    return NextResponse.json({ error: 'Email OTP processing failed' }, { status: 500 });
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
