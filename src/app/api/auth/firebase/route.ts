/**
 * POST /api/auth/firebase
 *
 * Sign in with Google through Firebase Authentication — completes the
 * third-party auth setup the founder configured in the Supabase dashboard.
 * FREE (Firebase Auth Spark plan; no billing, no per-login cost).
 *
 * Flow:
 *   1. Browser signs the person in with Google inside Firebase Auth
 *      (firebase-sign-in-button.tsx) and receives a Firebase ID token.
 *   2. THIS ROUTE auto-verifies that token server-side:
 *        - RS256 signature against Google's published JWKS for the Firebase
 *          service account (jose, cached remote key set).
 *        - issuer must be https://securetoken.google.com/<FIREBASE_PROJECT_ID>.
 *        - audience must equal FIREBASE_PROJECT_ID (token was issued for us).
 *        - expiry enforced by jose.
 *        - email must be present; email_verified accepted as true or absent
 *          (Firebase omits the claim for some providers) but NEVER false.
 *   3. Same account rules as /api/auth/google and /api/auth/login.
 *
 * SECURITY (founder's standing order, enforced here):
 *   - Firebase/Google sign-in can NEVER create or log into an ADMIN/STAFF
 *     account. Admin stays email+password only, granted solely by the founder.
 *   - Unapproved OWNER accounts stay blocked. New users are TENANT.
 *
 * Body: { idToken: "<Firebase ID token>" }
 * Returns: { user, token } — identical shape to /api/auth/login and
 * /api/auth/google, so the client session logic is unchanged.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { signToken } from '@/lib/jwt';

/* Firebase ID tokens are signed with Google's service-account keys. */
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const BASE_SELECT =
  'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

interface FirebaseClaims {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ ok: true; claims: FirebaseClaims } | { ok: false; status: number; message: string }> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    return {
      ok: false,
      status: 503,
      message: 'Firebase sign-in is not configured on the server yet (FIREBASE_PROJECT_ID missing)',
    };
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'invalid token';
    return {
      ok: false,
      status: 401,
      message: `Firebase token verification failed: ${reason}`,
    };
  }

  const sub = String(payload.sub || payload.user_id || '');
  const email = String(payload.email || '').toLowerCase();
  if (!sub || !email) {
    return { ok: false, status: 401, message: 'Firebase token is missing the required identity fields' };
  }

  // Google accounts inside Firebase always carry email_verified; other
  // providers may omit it. Accept true or absent — never an explicit false.
  if (payload.email_verified === false) {
    return {
      ok: false,
      status: 403,
      message: 'This email is not verified. Please use a verified account.',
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
    const idToken = String(body.idToken || body.credential || '');
    if (!idToken) {
      return NextResponse.json(
        { error: 'Missing Firebase ID token', code: 'ID_TOKEN_REQUIRED' },
        { status: 400 }
      );
    }

    /* ── 1. AUTO-VERIFY the token with Google's own keys ── */
    const verdict = await verifyFirebaseIdToken(idToken);
    if (!verdict.ok) {
      return NextResponse.json(
        { error: verdict.message, code: verdict.status === 503 ? 'FIREBASE_NOT_CONFIGURED' : 'FIREBASE_TOKEN_INVALID' },
        { status: verdict.status }
      );
    }
    const { sub, email, name, picture } = verdict.claims;

    /* ── 2. Resolve or create the app user (same rules as /api/auth/google) ── */
    const { data: existingRows } = await supabaseAdmin
      .from('users')
      .select(BASE_SELECT)
      .eq('email', email)
      .limit(1);
    let user: Record<string, unknown> | null = existingRows?.[0] || null;

    if (user) {
      const role = String(user.role || 'TENANT');

      // Founder's security order: social login never unlocks admin accounts.
      if (role === 'ADMIN' || role === 'STAFF') {
        return NextResponse.json(
          {
            error:
              'Admin accounts must sign in with the admin email and password. Firebase sign-in is for app users only.',
            code: 'ADMIN_FIREBASE_BLOCKED',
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
        console.error('POST /api/auth/firebase user create failed:', createErr?.message);
        return NextResponse.json(
          { error: 'Could not create your account. Please try again.', code: 'USER_CREATE_FAILED' },
          { status: 500 }
        );
      }
      user = created;
    }

    /* ── 3. Issue the StayEg session (same JWT system as every other login) ── */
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
        action: 'FIREBASE_LOGIN',
        entity_type: 'USER',
        entity_id: String(user.id),
        details: JSON.stringify({
          email,
          firebase_sub: sub,
          isNew: !existingRows?.[0],
          method: 'firebase_auth_google',
          at: new Date().toISOString(),
        }),
      });
    } catch {
      /* non-critical */
    }

    return NextResponse.json({ user, token });
  } catch (error) {
    console.error('POST /api/auth/firebase error:', error);
    return NextResponse.json({ error: 'Firebase sign-in failed' }, { status: 500 });
  }
}
