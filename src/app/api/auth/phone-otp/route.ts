/**
 * POST /api/auth/phone-otp
 *
 * StayEg phone verification using the persistent pool of 10 unique OTPs.
 *
 * Product flow (in-app code delivery — SMS gateway pending):
 *   1. User enters their phone number -> action=send
 *   2. Server assigns ONE of the 10 pool OTPs to this number (least-recently
 *      used first) and returns it as `verificationCode` — the UI DISPLAYS this
 *      code so the user can verify now (no SMS gateway is configured yet).
 *   3. User types the displayed code -> action=verify
 *   4. On success: phone recorded as verified (USER_VERIFICATION ledger) and,
 *      if a user with that phone exists, a session JWT is issued (login).
 *
 * Body: { action: 'send' | 'verify', phone, otp?, attachToSession? }
 *   - attachToSession (verify only): when true, the request must carry a valid
 *     session JWT and the verification is recorded against that user — used by
 *     the profile page to link a verified phone to the logged-in tenant.
 * GET  ?phone= -> { hasActiveOtp, expiresAt? }
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { signToken } from '@/lib/jwt';
import { requireSession } from '@/lib/api-auth';
import {
  assignPhoneOTP,
  verifyPhoneOTP,
  getActivePhoneAssignment,
  updateUserVerification,
  normalizePhone,
  PHONE_OTP_TTL_MINUTES,
  PHONE_OTP_POOL_SIZE,
} from '@/lib/otp-pool';

// Simple in-memory rate limiter (per phone + IP)
const sendLog = new Map<string, number[]>();

function rateLimited(key: string, maxPerWindow = 6, windowMs = 10 * 60_000): boolean {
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
    const rawPhone = String(body.phone || '');
    const cleanPhone = normalizePhone(rawPhone);

    if (cleanPhone.length !== 10) {
      return NextResponse.json({ error: 'Enter a valid 10-digit Indian mobile number' }, { status: 400 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const limitKey = `phone-otp:${cleanPhone}:${ip}`;

    if (action === 'send') {
      if (rateLimited(limitKey)) {
        return NextResponse.json(
          { error: 'Too many OTP requests. Please wait a few minutes and try again.' },
          { status: 429 }
        );
      }

      const { otp, expiresAt, slot } = await assignPhoneOTP(cleanPhone);

      // Audit trail → otp_verifications (structured registry, non-fatal)
      try {
        const { recordOtpIssued } = await import('@/lib/backend/activity');
        await recordOtpIssued(cleanPhone, otp, 'SMS');
      } catch { /* non-fatal */ }

      return NextResponse.json({
        success: true,
        data: {
          message: `Your StayEg verification code is ready. Use the code shown below to continue.`,
          expiresIn: PHONE_OTP_TTL_MINUTES * 60,
          expiresAt,
          verificationCode: otp,
          poolSlot: slot,
          poolSize: PHONE_OTP_POOL_SIZE,
        },
      });
    }

    if (action === 'verify') {
      const otp = String(body.otp || '');
      if (!/^\d{6}$/.test(otp)) {
        return NextResponse.json({ error: 'Enter the 6-digit verification code' }, { status: 400 });
      }

      const v = await verifyPhoneOTP(cleanPhone, otp);
      if (!v.ok) {
        return NextResponse.json({ error: v.error }, { status: v.status || 401 });
      }

      // Optionally attach the verification to the logged-in session user
      if (body.attachToSession) {
        const authResult = await requireSession(request);
        if ('error' in authResult) {
          return NextResponse.json({ error: 'Session expired. Please log in again.' }, { status: 401 });
        }
        await updateUserVerification(authResult.user.id, {
          phone: `+91${cleanPhone}`,
          phoneVerifiedAt: new Date().toISOString(),
        }).catch(() => null);

        // Also persist the phone on the user row (best-effort)
        await supabase
          .from('users')
          .update({ phone: `+91${cleanPhone}`, updated_at: new Date().toISOString() })
          .eq('id', authResult.user.id);

        const { data: refreshed } = await supabase
          .from('users')
          .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
          .eq('id', authResult.user.id)
          .single();

        return NextResponse.json({
          success: true,
          data: {
            user: refreshed ? formatUser(refreshed as Record<string, unknown>) : null,
            phoneVerified: true,
            phone: cleanPhone,
          },
        });
      }

      // Find a user with this phone (multiple stored formats possible)
      const variants = [`+91${cleanPhone}`, cleanPhone, `91${cleanPhone}`];
      const { data: users } = await supabase
        .from('users')
        .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
        .in('phone', variants)
        .limit(1);

      const user = users?.[0];

      if (user) {
        await updateUserVerification(user.id, {
          phone: `+91${cleanPhone}`,
          phoneVerifiedAt: new Date().toISOString(),
        }).catch(() => null);

        // Welcome + poll-invite notifications (idempotent, non-blocking)
        const { sendWelcomeNotifications } = await import('@/lib/welcome-notifications');
        sendWelcomeNotifications({ id: user.id, name: user.name }).catch(() => null);

        const token = await signToken({ userId: user.id, email: user.email, role: user.role });
        return NextResponse.json({
          success: true,
          data: {
            user: formatUser(user as Record<string, unknown>),
            token,
            isNewUser: false,
            phoneVerified: true,
          },
        });
      }

      // No user yet — phone verified, can be attached during signup/profile
      return NextResponse.json({
        success: true,
        data: {
          isNewUser: true,
          phoneVerified: true,
          phone: cleanPhone,
        },
      });
    }

    return NextResponse.json({ error: 'Invalid action. Use "send" or "verify".' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/auth/phone-otp error:', error);
    return NextResponse.json({ error: 'Phone OTP processing failed' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const raw = new URL(request.url).searchParams.get('phone') || '';
    const cleanPhone = normalizePhone(raw);
    if (cleanPhone.length !== 10) {
      return NextResponse.json({ error: 'Enter a valid 10-digit phone number' }, { status: 400 });
    }

    const assignment = await getActivePhoneAssignment(cleanPhone);
    if (!assignment) {
      return NextResponse.json({ hasActiveOtp: false });
    }
    return NextResponse.json({ hasActiveOtp: true, expiresAt: assignment.expiresAt });
  } catch {
    return NextResponse.json({ hasActiveOtp: false });
  }
}
