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
import { signInWithPassword, findEmailByUsername, getUserCredentials, setAuthPassword } from '@/lib/supabase-auth';
import { verifyPassword } from '@/lib/password';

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

      /* ── Ledger fallback + self-heal ──
         HISTORIC BUG: some Supabase create/update calls silently produced
         auth accounts WITHOUT a usable password (documented in
         supabase-auth.ts). Those accounts hold a VALID bcrypt hash in the
         app-side USER_CREDENTIAL ledger, but grant_type=password always
         failed — users could never log in with the password they created.
         Fix: verify against the ledger hash; on match, log the user in AND
         repair the GoTrue password so future sign-ins hit the normal path. */
      if (invalid) {
        let ledgerOk = false;
        try {
          const ledger = await getUserCredentials(String(user.id));
          if (ledger?.passwordHash) {
            ledgerOk = await verifyPassword(password, ledger.passwordHash);
          }
        } catch (e) {
          console.warn('login ledger fallback error:', e);
        }
        if (ledgerOk) {
          // Self-heal GoTrue (fire-and-forget — never block the login)
          void setAuthPassword(email, password).catch(() => {});
        } else {
          // Admin accounts NEVER get the OTP fallback — password only.
          const adminAccount = String(user.role || '') === 'ADMIN';
          return NextResponse.json(
            {
              error: adminAccount
                ? 'That admin password did not match. Admin login is password-only — try again or reset your password.'
                : 'That password did not match. You can try again, log in with an OTP code, or reset your password.',
              code: 'INVALID_PASSWORD',
              hint: adminAccount ? 'password_only' : 'otp_available',
            },
            { status: 401 }
          );
        }
      } else {
        return NextResponse.json(
          { error: auth.message, code: auth.code },
          { status: auth.status || 500 }
        );
      }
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
