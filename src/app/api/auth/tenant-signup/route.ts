/**
 * POST /api/auth/tenant-signup
 *
 * Completes tenant signup AFTER the email OTP has been verified.
 * Body: { signupToken, userId, password, name, phone?, gender?, city?, occupation? }
 *   - signupToken: 15-minute purpose-scoped JWT issued by /api/auth/email-otp
 *     (proof that the person controls the email address).
 *   - userId: the User ID (username) the user chooses for login.
 *   - password: stored as a REAL password in Supabase Auth, enabling
 *     User ID / email + password login afterwards.
 *
 * Creates a TENANT user with email_verified = true (stored in the
 * USER_VERIFICATION ledger) and returns { user, token } (auto login).
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { signToken, verifyPurposeToken } from '@/lib/jwt';
import { updateUserVerification, normalizeEmail, normalizePhone } from '@/lib/otp-pool';
import {
  validateUsername,
  validatePassword,
  isUsernameAvailable,
  setAuthPassword,
  saveUserCredentials,
  findAuthUserByEmail,
  getUserCredentials,
} from '@/lib/supabase-auth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { signupToken, name, phone, gender, city, occupation } = body;
    // Accept both field names (userId preferred, username as alias)
    const username = String(body.userId || body.username || '').trim();
    const password = String(body.password || '');

    if (!signupToken) {
      return NextResponse.json({ error: 'Email verification token is missing. Please verify your email first.' }, { status: 400 });
    }

    const payload = await verifyPurposeToken<{ email?: string }>(String(signupToken), 'tenant-email-signup');
    if (!payload || !payload.email) {
      return NextResponse.json(
        { error: 'Email verification expired or invalid. Please verify your email again.' },
        { status: 401 }
      );
    }

    const email = normalizeEmail(payload.email);

    if (!name || String(name).trim().length < 2) {
      return NextResponse.json({ error: 'Please enter your full name' }, { status: 400 });
    }

    /* ── User ID + password validation (required for every new account) ── */
    const uname = validateUsername(username);
    if (!uname.ok) {
      return NextResponse.json({ error: uname.message }, { status: 400 });
    }
    const pass = validatePassword(password);
    if (!pass.ok) {
      return NextResponse.json({ error: pass.message }, { status: 400 });
    }
    if (!(await isUsernameAvailable(username))) {
      return NextResponse.json({ error: 'That User ID is already taken. Please choose another one.' }, { status: 409 });
    }

    // Duplicate check (account may have been created meanwhile, e.g. double submit)
    const { data: existing } = await supabase
      .from('users')
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
      .eq('email', email)
      .limit(1);

    if (existing && existing.length > 0) {
      const u = existing[0];

      // Account exists but was created without a password (legacy OTP signup):
      // allow this verified flow to attach the chosen User ID + password.
      const creds = await getUserCredentials(u.id);
      const authUser = await findAuthUserByEmail(email);
      // NOTE: email_confirmed alone is NOT proof of a password — OTP-created
      // accounts are auto-confirmed. Only `hasPassword` counts as "real".
      const hasRealPassword = !!authUser && authUser.hasPassword;

      if (!hasRealPassword) {
        const takenByOther =
          (await isUsernameAvailable(username)) === false &&
          creds?.username?.toLowerCase() !== username.toLowerCase();
        if (takenByOther) {
          return NextResponse.json({ error: 'That User ID is already taken. Please choose another one.' }, { status: 409 });
        }
        const pwd = await setAuthPassword(email, password);
        if (!pwd.ok) {
          return NextResponse.json({ error: 'Could not set your password. Please try again.' }, { status: 500 });
        }
        await saveUserCredentials(u.id, {
          username,
          authUserId: pwd.data.authUserId,
          email,
        });
        // Email verified in this flow — reflect it on the user row too
        if (!u.is_verified) {
          await supabase.from('users').update({ is_verified: true }).eq('id', u.id);
        }
        const token = await signToken({ userId: u.id, email: u.email, role: u.role });
        return NextResponse.json({
          user: {
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone || '',
            role: u.role,
            avatar: u.avatar || '',
            gender: u.gender || '',
            isVerified: !!u.is_verified,
            city: u.city || '',
            occupation: u.occupation || '',
            createdAt: u.created_at,
          },
          token,
          alreadyExisted: true,
          passwordAttached: true,
        });
      }

      return NextResponse.json(
        { error: 'An account with this email already exists. Please log in with your User ID and password.', code: 'ACCOUNT_EXISTS' },
        { status: 409 }
      );
    }

    // Optional phone uniqueness check
    const cleanPhone = phone ? normalizePhone(String(phone)) : null;
    if (cleanPhone && cleanPhone.length === 10) {
      const { data: dupe } = await supabase
        .from('users')
        .select('id')
        .eq('phone', `+91${cleanPhone}`)
        .limit(1);
      if (!dupe || dupe.length === 0) {
        const { data: dupe2 } = await supabase
          .from('users')
          .select('id')
          .eq('phone', cleanPhone)
          .limit(1);
        if (dupe2 && dupe2.length > 0) {
          return NextResponse.json({ error: 'This phone number is already registered. Please use another number or leave it blank.' }, { status: 409 });
        }
      }
    }

    const { data: created, error } = await supabase
      .from('users')
      .insert({
        name: String(name).trim(),
        email,
        phone: cleanPhone && cleanPhone.length === 10 ? `+91${cleanPhone}` : null,
        role: 'TENANT',
        gender: gender && ['MALE', 'FEMALE', 'OTHER'].includes(String(gender)) ? String(gender) : null,
        city: city ? String(city).trim() : null,
        occupation: occupation ? String(occupation).trim() : null,
        avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
        // Email was just verified via the one-time OTP purpose token —
        // mark the account verified at creation (100% real mail verification).
        is_verified: true,
        is_approved: true,
      })
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
      .single();

    if (error || !created) {
      console.error('tenant-signup insert error:', error?.message);
      return NextResponse.json({ error: 'Could not create your account. Please try again.' }, { status: 500 });
    }

    // Mark email as verified in the verification ledger
    await updateUserVerification(created.id, {
      email,
      emailVerifiedAt: new Date().toISOString(),
    }).catch(() => null);

    /* ── Real password setup in Supabase Auth + username ledger ── */
    const pwd = await setAuthPassword(email, password);
    if (!pwd.ok) {
      console.error('tenant-signup setAuthPassword failed:', pwd.code, pwd.message);
      return NextResponse.json(
        { error: 'Account created but password setup failed. Use "Forgot password" to set it, or try signing up again.' },
        { status: 502 }
      );
    }
    await saveUserCredentials(created.id, {
      username,
      authUserId: pwd.data.authUserId,
      email,
    });

    // Welcome + poll-invite notifications (idempotent, non-blocking)
    const { sendWelcomeNotifications } = await import('@/lib/welcome-notifications');
    sendWelcomeNotifications({ id: created.id, name: created.name }).catch(() => null);

    const token = await signToken({ userId: created.id, email, role: 'TENANT' });

    return NextResponse.json(
      {
        user: {
          id: created.id,
          name: created.name,
          email: created.email,
          phone: created.phone || '',
          role: created.role,
          avatar: created.avatar || '',
          gender: created.gender || '',
          isVerified: !!created.is_verified,
          city: created.city || '',
          occupation: created.occupation || '',
          createdAt: created.created_at,
        },
        token,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/auth/tenant-signup error:', error);
    return NextResponse.json({ error: 'Signup failed. Please try again.' }, { status: 500 });
  }
}
