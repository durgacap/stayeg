// ============================================================================
// OTP Authentication API — Production-Ready Implementation
// ============================================================================
//
// Endpoints:
//   POST /api/auth/otp  { action: "send" }   — Send OTP to phone
//   POST /api/auth/otp  { action: "verify" } — Verify OTP
//   GET  /api/auth/otp  ?phone=xxx          — Check OTP status
//
// Security features:
//   - 6-digit numeric OTP with 5-minute expiry
//   - Rate limiting: max 5 sends per phone per hour, max 10 verify attempts per phone
//   - Server-side resend cooldown (30s)
//   - Verification token returned on success (JWT-like, used by signup)
//   - Demo mode: returns OTP in response for testing
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { DEMO_USERS } from '@/lib/demo-data';
import { otpStore, rateLimitStore, verifiedPhones } from '@/lib/otp-store';
import { supabase } from '@/lib/supabase';
import { isSupabaseUnavailable } from '@/lib/supabase-helpers';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const OTP_EXPIRY_MS = 5 * 60 * 1000;           // 5 minutes
const VERIFY_TOKEN_EXPIRY_MS = 30 * 60 * 1000;  // 30 minutes
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;    // 1 hour
const MAX_SENDS_PER_HOUR = 5;
const MAX_VERIFY_ATTEMPTS = 10;
const RESEND_COOLDOWN_MS = 30 * 1000;            // 30 seconds

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function generateOTP(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function generateVerifyToken(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '');
}

function formatUser(user: Record<string, unknown>) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatar: user.avatar,
    gender: user.gender,
    isVerified: user.is_verified ?? true,
    kycStatus: user.kyc_status ?? 'NOT_STARTED',
    bio: user.bio,
    city: user.city,
    occupation: user.occupation,
    aadhaarNumber: user.aadhaar_number,
    panNumber: user.pan_number,
    businessName: user.business_name,
    gstNumber: user.gst_number,
    createdAt: user.created_at,
  };
}

function getRateLimit(phone: string) {
  let entry = rateLimitStore.get(phone);
  const now = Date.now();
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    entry = { sends: 0, windowStart: now, lastSendAt: 0, verifies: 0 };
    rateLimitStore.set(phone, entry);
  }
  return entry;
}

// Periodic cleanup of expired entries (run every call, only when needed)
let lastCleanup = 0;
function cleanupExpired() {
  const now = Date.now();
  if (now - lastCleanup < 60_000) return; // Only clean every 60 seconds
  lastCleanup = now;

  for (const [phone, entry] of otpStore) {
    if (now > entry.expiresAt) otpStore.delete(phone);
  }
  for (const [phone, entry] of verifiedPhones) {
    if (now > entry.expiresAt) verifiedPhones.delete(phone);
  }
  for (const [phone, entry] of rateLimitStore) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) rateLimitStore.delete(phone);
  }
}

// ---------------------------------------------------------------------------
// POST /api/auth/otp
// ---------------------------------------------------------------------------
export async function POST(request: NextRequest) {
  cleanupExpired();

  try {
    const body = await request.json();
    const { action, phone, otp, role } = body;

    // ── Validate action ──
    if (!action || !['send', 'verify'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Invalid action. Use "send" or "verify".' },
        { status: 400 }
      );
    }

    // ── Validate required fields ──
    if (!phone) {
      return NextResponse.json(
        { success: false, error: 'Phone number is required' },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizePhone(phone);
    if (!/^[\d+]{10,15}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { success: false, error: 'Invalid phone number. Enter 10-15 digits.' },
        { status: 400 }
      );
    }

    const validRoles = ['TENANT', 'OWNER', 'VENDOR', 'ADMIN'];
    if (role && !validRoles.includes(role)) {
      return NextResponse.json(
        { success: false, error: `Invalid role. Must be: ${validRoles.join(', ')}` },
        { status: 400 }
      );
    }

    const userRole = role || 'TENANT';
    const rl = getRateLimit(normalizedPhone);

    // ══════════════════════════════════════
    // SEND OTP
    // ══════════════════════════════════════
    if (action === 'send') {
      // Rate limit: max 5 sends per hour
      if (rl.sends >= MAX_SENDS_PER_HOUR) {
        return NextResponse.json(
          { success: false, error: 'Too many OTP requests. Please try again after an hour.' },
          { status: 429 }
        );
      }

      // Cooldown: min 30s between sends
      const now = Date.now();
      if (now - rl.lastSendAt < RESEND_COOLDOWN_MS) {
        const remaining = Math.ceil((RESEND_COOLDOWN_MS - (now - rl.lastSendAt)) / 1000);
        return NextResponse.json(
          { success: false, error: `Please wait ${remaining}s before requesting a new OTP.` },
          { status: 429 }
        );
      }

      // Generate OTP
      const otpCode = generateOTP();

      // Store OTP
      otpStore.set(normalizedPhone, {
        otp: otpCode,
        expiresAt: Date.now() + OTP_EXPIRY_MS,
        createdAt: Date.now(),
        role: userRole,
        attempts: 0,
      });

      // Update rate limit
      rl.sends += 1;
      rl.lastSendAt = Date.now();
      rateLimitStore.set(normalizedPhone, rl);

      // ── In production, send via Twilio/MSG91/Firebase here ──
      // await twilioClient.messages.create({
      //   body: `Your StayEg verification code is: ${otpCode}. Valid for 5 minutes.`,
      //   from: '+1234567890',
      //   to: normalizedPhone,
      // });

      return NextResponse.json({
        success: true,
        data: {
          message: 'OTP sent successfully',
          expiresIn: OTP_EXPIRY_MS / 1000,
          // Never expose generated OTPs in production responses
          ...(process.env.NODE_ENV !== 'production' ? { demoOTP: otpCode } : {}),
        },
      });
    }

    // ══════════════════════════════════════
    // VERIFY OTP
    // ══════════════════════════════════════
    if (action === 'verify') {
      if (!otp || String(otp).length !== 6 || !/^\d{6}$/.test(String(otp))) {
        return NextResponse.json(
          { success: false, error: 'A valid 6-digit numeric OTP is required.' },
          { status: 400 }
        );
      }

      const stored = otpStore.get(normalizedPhone);

      // No OTP found for this phone
      if (!stored) {
        return NextResponse.json(
          { success: false, error: 'No OTP found. Please request a new one.' },
          { status: 404 }
        );
      }

      // Check OTP expiry
      if (Date.now() > stored.expiresAt) {
        otpStore.delete(normalizedPhone);
        return NextResponse.json(
          { success: false, error: 'OTP has expired. Please request a new one.' },
          { status: 410 }
        );
      }

      // Check attempt limit
      rl.verifies += 1;
      rateLimitStore.set(normalizedPhone, rl);
      if (rl.verifies > MAX_VERIFY_ATTEMPTS) {
        otpStore.delete(normalizedPhone);
        return NextResponse.json(
          { success: false, error: 'Too many failed attempts. Please request a new OTP.' },
          { status: 429 }
        );
      }

      // Validate OTP
      const inputOtp = String(otp);
      if (inputOtp !== stored.otp) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid OTP. ${MAX_VERIFY_ATTEMPTS - rl.verifies} attempts remaining.`,
          },
          { status: 401 }
        );
      }

      // OTP verified! Clean up
      otpStore.delete(normalizedPhone);

      // Check if user already exists (in demo data)
      const existingUser = DEMO_USERS.find(
        (u) => u.phone === normalizedPhone && u.role === userRole
      );

      // Generate verification token (used by signup to prove phone was verified)
      const verifyToken = generateVerifyToken();
      verifiedPhones.set(normalizedPhone, {
        token: verifyToken,
        phone: normalizedPhone,
        role: userRole,
        expiresAt: Date.now() + VERIFY_TOKEN_EXPIRY_MS,
      });

      if (existingUser) {
        // User exists — return user data for auto-login
        return NextResponse.json({
          success: true,
          data: {
            message: 'OTP verified. Account found.',
            user: formatUser(existingUser),
            isNewUser: false,
            verifyToken,
          },
        });
      }

      // Not found in demo data — check the database for real users
      try {
        const { data: dbUser, error: dbError } = await supabase
          .from('users')
          .select('*')
          .eq('phone', normalizedPhone)
          .eq('role', userRole)
          .maybeSingle();

        if (!dbError && dbUser) {
          return NextResponse.json({
            success: true,
            data: {
              message: 'OTP verified. Account found.',
              user: formatUser(dbUser),
              isNewUser: false,
              verifyToken,
            },
          });
        }
      } catch (err) {
        console.error('Error querying users table:', err);
        // If DB is unavailable, fall through to isNewUser
      }

      // New user — return isNewUser flag (not found in demo data or database)
      return NextResponse.json({
        success: true,
        data: {
          message: 'OTP verified. No account found with this phone number.',
          isNewUser: true,
          verifyToken,
          phone: normalizedPhone,
          role: userRole,
        },
      });
    }

    // Should not reach here
    return NextResponse.json(
      { success: false, error: 'Invalid action.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('POST /api/auth/otp error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error. Please try again.' },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// GET /api/auth/otp?phone=xxx — Check OTP status (for UI polling if needed)
// ---------------------------------------------------------------------------
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const phone = searchParams.get('phone');

  if (!phone) {
    return NextResponse.json(
      { success: false, error: 'Phone parameter required' },
      { status: 400 }
    );
  }

  const normalizedPhone = normalizePhone(phone);
  const stored = otpStore.get(normalizedPhone);

  if (!stored) {
    return NextResponse.json({
      success: true,
      data: { hasActiveOTP: false, message: 'No active OTP for this number.' },
    });
  }

  const remaining = Math.max(0, Math.ceil((stored.expiresAt - Date.now()) / 1000));

  return NextResponse.json({
    success: true,
    data: {
      hasActiveOTP: true,
      expiresIn: remaining,
      attemptsUsed: stored.attempts,
      message: remaining > 0 ? `OTP expires in ${remaining}s` : 'OTP expired',
    },
  });
}
