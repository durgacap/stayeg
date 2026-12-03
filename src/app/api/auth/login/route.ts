/**
 * POST /api/auth/login
 *
 * Password login with either the User ID (username) or the email address.
 * The password check is REAL — it hits Supabase Auth (GoTrue) with
 * grant_type=password, so credentials live server-side.
 *
 * Body: { identifier, password }  (identifier = username or email)
 *       { email | phone, password }  (legacy clients)
 *
 * Returns user data + StayEg JWT on success.
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { signToken } from '@/lib/jwt';
import { signInWithPassword, findEmailByUsername, getUserCredentials } from '@/lib/supabase-auth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const password = String(body.password || '');
    const identifier = String(
      body.identifier || body.email || body.username || ''
    ).trim();

    if (!identifier && !body.phone) {
      return NextResponse.json({ error: 'User ID or email is required', code: 'IDENTIFIER_REQUIRED' }, { status: 400 });
    }

    const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

    /* ── Resolve the identifier to an app user ──
       1) If it looks like an email → query users by email.
       2) Otherwise treat it as a User ID → resolve via the credentials ledger. */
    let user: Record<string, unknown> | null = null;
    let email = '';

    if (identifier.includes('@')) {
      email = identifier.toLowerCase().trim();
      const { data } = await supabase
        .from('users')
        .select(baseSelect)
        .eq('email', email)
        .limit(1);
      user = data?.[0] || null;
    } else {
      const ledgerEmail = await findEmailByUsername(identifier);
      if (ledgerEmail) {
        email = ledgerEmail.toLowerCase();
        const { data } = await supabase
          .from('users')
          .select(baseSelect)
          .eq('email', email)
          .limit(1);
        user = data?.[0] || null;
      }
    }

    // Legacy path: phone identifier (OTP users without passwords)
    if (!user && body.phone) {
      const { data } = await supabase
        .from('users')
        .select(baseSelect)
        .eq('phone', String(body.phone).trim())
        .limit(1);
      user = data?.[0] || null;
      if (user) email = String(user.email || '').toLowerCase();
    }

    if (!user) {
      return NextResponse.json({ error: 'Account not found. Check your User ID or email.', code: 'USER_NOT_FOUND' }, { status: 404 });
    }

    /* ── Password check (REAL via Supabase Auth) ── */
    if (!password) {
      return NextResponse.json(
        { error: 'Please enter your password. You can also log in with an OTP code.', code: 'PASSWORD_REQUIRED' },
        { status: 400 }
      );
    }

    if (!email) {
      // No email on the account (phone-only user) → password not available
      return NextResponse.json(
        { error: 'This account has no password. Please log in with an OTP code.', code: 'NO_PASSWORD' },
        { status: 400 }
      );
    }

    const auth = await signInWithPassword(email, password);
    if (!auth.ok) {
      const invalid = /invalid|incorrect|wrong|credential/i.test(auth.message) || auth.status === 400;

      /* ── Honest failure handling ──
         NOTE: this Supabase version never returns `encrypted_password` in the
         admin API, so we CANNOT reliably distinguish "wrong password" from
         "password was never saved". Both cases return invalid_credentials.
         So instead of a misleading claim, we return a dual-path message: the
         user can retry the password, use OTP login, or reset the password —
         the login UI renders those actions when it sees INVALID_PASSWORD. */
      if (invalid) {
        return NextResponse.json(
          {
            error: 'That password did not match. You can try again, log in with an OTP code, or reset your password.',
            code: 'INVALID_PASSWORD',
            hint: 'otp_available',
          },
          { status: 401 }
        );
      }

      return NextResponse.json(
        { error: invalid ? 'Incorrect password. Try again or reset it.' : auth.message, code: invalid ? 'INVALID_PASSWORD' : auth.code },
        { status: invalid ? 401 : auth.status || 500 }
      );
    }

    // Check if OWNER account is pending approval
    if (user.role === 'OWNER' && !user.is_approved) {
      return NextResponse.json({
        error: 'Your PG Owner account is pending approval',
        code: 'PENDING_APPROVAL'
      }, { status: 403 });
    }

    // Generate StayEg JWT (app session, decoupled from Supabase session)
    const token = await signToken({
      userId: String(user.id),
      email: String(user.email || email),
      role: String(user.role || 'TENANT'),
    });

    return NextResponse.json({
      user,
      token,
      username: (await getUserCredentials(String(user.id)))?.username || undefined,
    });
  } catch (error) {
    console.error('POST /api/auth/login error:', error);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
