/**
 * POST /api/auth/firebase
 *
 * Unified Firebase Authentication bridge (100% FREE on Firebase Spark plan):
 *   - Google Sign-In (`google.com` via signInWithPopup)
 *   - Email / Password Sign-In & Sign-Up (`password` with free email verification)
 *
 * Security invariants:
 *   1. Verifies RS256 signature, issuer, audience, and expiry against Google's
 *      published JWKS (`securetoken@system.gserviceaccount.com`) using the
 *      provisioned projectId from `firebase-applet-config.json` (or env).
 *   2. Email/Password logins MUST have `email_verified === true`.
 *   3. Google/social login NEVER unlocks or creates an ADMIN/STAFF account.
 *   4. When Supabase is configured (`isSupabaseReady()`), syncs the user profile
 *      into Supabase Postgres (`users` table — the main app database).
 *      When Supabase is still on placeholder env values, issues a valid
 *      StayEg session backed directly by the verified Firebase identity.
 */
import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseIdToken } from '@/lib/firebase/auth-verify';
import { isSupabaseReady, isSupabaseNetworkError } from '@/lib/supabase';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { signToken } from '@/lib/jwt';
import { isMainAdminEmail } from '@/lib/admin-access';

const BASE_SELECT =
  'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const idToken = String(body.idToken || body.credential || '').trim();
    if (!idToken) {
      return NextResponse.json(
        { error: 'Missing Firebase ID token', code: 'ID_TOKEN_REQUIRED' },
        { status: 400 }
      );
    }

    // 1. Verify token against Google's public keys
    const verdict = await verifyFirebaseIdToken(idToken);
    if (!verdict.ok) {
      return NextResponse.json(
        { error: verdict.message, code: verdict.code },
        { status: verdict.status }
      );
    }

    const { sub, email, emailVerified, signInProvider, name, picture } = verdict.claims;
    const isPasswordAuth = signInProvider === 'password';
    const isGoogleAuth = signInProvider === 'google.com';

    // Email/password accounts MUST complete free Firebase email verification first.
    if (isPasswordAuth && !emailVerified) {
      return NextResponse.json(
        {
          error:
            'Please verify your email address first. Open the verification link sent to your inbox, then try again.',
          code: 'EMAIL_NOT_VERIFIED',
        },
        { status: 403 }
      );
    }

    // 2. Main app DB sync (Supabase) when configured
    let user: Record<string, unknown> | null = null;
    let isNew = false;
    let supabaseSynced = false;

    if (isSupabaseReady()) {
      try {
        const { data: existingRows, error: lookupErr } = await supabaseAdmin
          .from('users')
          .select(BASE_SELECT)
          .eq('email', email)
          .limit(1);

        if (lookupErr) {
          if (!isSupabaseNetworkError(lookupErr)) {
            console.warn('POST /api/auth/firebase supabase lookup warning:', lookupErr.message);
          }
        } else {
          user = (existingRows?.[0] as Record<string, unknown>) || null;

          if (user) {
            const role = String(user.role || 'TENANT');

            // Standing security order: social login never unlocks ADMIN/STAFF.
            if (isGoogleAuth && (role === 'ADMIN' || role === 'STAFF')) {
              return NextResponse.json(
                {
                  error:
                    'Admin accounts must sign in with email and password. Google sign-in is for app users only.',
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
                if (updated) user = updated as Record<string, unknown>;
              } catch {
                /* cosmetic update — never block login */
              }
            }
            supabaseSynced = true;
          } else {
            const initialRole =
              isPasswordAuth && emailVerified && isMainAdminEmail(email) ? 'ADMIN' : 'TENANT';
            const { data: created, error: createErr } = await supabaseAdmin
              .from('users')
              .insert({
                name: (name || email.split('@')[0]).slice(0, 80),
                email,
                phone: null,
                role: initialRole,
                is_verified: emailVerified,
                is_approved: true,
                avatar: picture || null,
                city: 'Bangalore',
              })
              .select(BASE_SELECT)
              .single();

            if (!createErr && created) {
              user = created as Record<string, unknown>;
              isNew = true;
              supabaseSynced = true;
            } else if (createErr && !isSupabaseNetworkError(createErr)) {
              console.error('POST /api/auth/firebase user create failed:', createErr.message);
            }
          }
        }
      } catch (err) {
        if (!isSupabaseNetworkError(err)) {
          console.warn('POST /api/auth/firebase supabase sync skipped:', err);
        }
      }
    }

    // Fallback identity object when Supabase isn't configured yet (never grants
    // ADMIN to social login; only verified password login for founder email).
    if (!user) {
      const derivedRole =
        isPasswordAuth && emailVerified && isMainAdminEmail(email) ? 'ADMIN' : 'TENANT';
      user = {
        id: sub,
        name: (name || email.split('@')[0]).slice(0, 80),
        email,
        phone: null,
        role: derivedRole,
        avatar: picture || null,
        gender: null,
        is_verified: emailVerified,
        is_approved: true,
        city: 'Bangalore',
        occupation: null,
        bio: null,
        created_at: new Date().toISOString(),
      };
    }

    // 3. Issue StayEg JWT so all existing Supabase routes stay seamless
    const token = await signToken({
      userId: String(user.id),
      email: String(user.email || email),
      role: String(user.role || 'TENANT'),
    });

    // 4. Optional audit entry when Supabase is ready
    if (supabaseSynced && isSupabaseReady()) {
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
            provider: signInProvider,
            emailVerified,
            isNew,
            at: new Date().toISOString(),
          }),
        });
      } catch {
        /* non-critical */
      }
    }

    return NextResponse.json({
      user,
      token,
      authBackend: 'firebase',
      emailVerified,
      supabaseSynced,
    });
  } catch (error) {
    console.error('POST /api/auth/firebase error:', error);
    return NextResponse.json({ error: 'Firebase sign-in failed' }, { status: 500 });
  }
}
