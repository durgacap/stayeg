/**
 * POST /api/auth/google
 *
 * Sign in with Google — official "Sign in with Google" (GIS) flow, FREE.
 *
 * Flow:
 *   1. Browser renders Google's own button (Google Identity Services).
 *   2. Google popup verifies the person and returns a signed ID token.
 *   3. THIS ROUTE auto-verifies the token server-side:
 *        - RS256 signature against Google's published JWKS (jose).
 *        - issuer must be accounts.google.com.
 *        - audience must equal OUR GOOGLE_CLIENT_ID (token was issued for us).
 *        - expiry enforced by jose.
 *        - email must be Google-verified (email_verified === true).
 *   4. Existing users log into their own account. New users get a TENANT
 *      account created automatically (no password stored, ever).
 *
 * SECURITY (founder's order, enforced here):
 *   - Google sign-in can NEVER create or log into an ADMIN/STAFF account.
 *     Admin access stays email+password only, granted solely by the founder.
 *   - Unapproved OWNER accounts stay blocked (same rule as /api/auth/login).
 *
 * Body: { credential: "<Google ID token>" }
 * Returns: { user, token }  — identical shape to /api/auth/login.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { signToken } from '@/lib/jwt';

/* Google's public signing keys — fetched + cached by jose automatically. */
const GOOGLE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs')
);

const BASE_SELECT =
  'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

interface GoogleClaims {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

async function verifyGoogleIdToken(
  credential: string
): Promise<{ ok: true; claims: GoogleClaims } | { ok: false; status: number; message: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return { ok: false, status: 503, message: 'Google sign-in is not configured on the server yet' };
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(credential, GOOGLE_JWKS, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'invalid token';
    return {
      ok: false,
      status: 401,
      message: `Google token verification failed: ${reason}`,
    };
  }

  const sub = String(payload.sub || '');
  const email = String(payload.email || '').toLowerCase();
  if (!sub || !email) {
    return { ok: false, status: 401, message: 'Google token is missing the required identity fields' };
  }
  if (payload.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      message: 'This Google email is not verified. Please use a verified Google account.',
    };
  }

  return {
    ok: true,
    claims: {
      sub,
      email,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const credential = String(body.credential || '');
    if (!credential) {
      return NextResponse.json(
        { error: 'Missing Google credential', code: 'CREDENTIAL_REQUIRED' },
        { status: 400 }
      );
    }

    /* ── 1. AUTO-VERIFY the token with Google's own keys ── */
    const verdict = await verifyGoogleIdToken(credential);
    if (!verdict.ok) {
      return NextResponse.json(
        { error: verdict.message, code: 'GOOGLE_TOKEN_INVALID' },
        { status: verdict.status }
      );
    }
    const { sub, email, name, picture } = verdict.claims;

    /* ── 2. Resolve or create the app user ── */
    const { data: existingRows } = await supabaseAdmin
      .from('users')
      .select(BASE_SELECT)
      .eq('email', email)
      .limit(1);
    let user: Record<string, unknown> | null = existingRows?.[0] || null;

    if (user) {
      const role = String(user.role || 'TENANT');

      // Founder's security order: Google never unlocks admin accounts.
      if (role === 'ADMIN' || role === 'STAFF') {
        return NextResponse.json(
          {
            error:
              'Admin accounts must sign in with the admin email and password. Google sign-in is for app users only.',
            code: 'ADMIN_GOOGLE_BLOCKED',
          },
          { status: 403 }
        );
      }
      if (role === 'OWNER' && user.is_approved === false) {
        return NextResponse.json(
          { error: 'Your PG Owner account is pending approval', code: 'PENDING_APPROVAL' },
          { status: 403 }
        );
      }
      if (user.is_approved === false) {
        return NextResponse.json(
          { error: 'This account has been disabled. Please contact support.', code: 'ACCOUNT_DISABLED' },
          { status: 403 }
        );
      }

      // First Google login on an existing account → remember the avatar.
      if (picture && !user.avatar) {
        try {
          const { data: updated } = await supabaseAdmin
            .from('users')
            .update({ avatar: picture, updated_at: new Date().toISOString() })
            .eq('id', String(user.id))
            .select(BASE_SELECT)
            .single();
          if (updated) user = updated;
        } catch {
          /* avatar is cosmetic — never block the login */
        }
      }
    } else {
      const { data: created, error: createErr } = await supabaseAdmin
        .from('users')
        .insert({
          name: (name || email.split('@')[0]).slice(0, 80),
          email,
          phone: null,
          role: 'TENANT',
          is_verified: true,
          is_approved: true,
          avatar: picture || null,
          city: 'Bangalore',
        })
        .select(BASE_SELECT)
        .single();

      if (createErr || !created) {
        console.error('POST /api/auth/google user create failed:', createErr?.message);
        return NextResponse.json(
          { error: 'Could not create your account. Please try again.', code: 'USER_CREATE_FAILED' },
          { status: 500 }
        );
      }
      user = created;
    }

    /* ── 3. Issue the StayEg session (same JWT system as password login) ── */
    const token = await signToken({
      userId: String(user.id),
      email: String(user.email || email),
      role: String(user.role || 'TENANT'),
    });

    /* ── 4. Ledger entry (dashboard visibility; never blocks the login) ── */
    try {
      await supabaseAdmin.from('activity_log').insert({
        owner_id: String(user.id),
        pg_id: null,
        action: 'GOOGLE_LOGIN',
        entity_type: 'USER',
        entity_id: String(user.id),
        details: JSON.stringify({
          email,
          google_sub: sub,
          isNew: !existingRows?.[0],
          method: 'google_identity_services',
          at: new Date().toISOString(),
        }),
      });
    } catch {
      /* non-critical */
    }

    return NextResponse.json({ user, token });
  } catch (error) {
    console.error('POST /api/auth/google error:', error);
    return NextResponse.json({ error: 'Google sign-in failed' }, { status: 500 });
  }
}
