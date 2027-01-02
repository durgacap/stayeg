/**
 * Server-side Firebase ID token verifier (RS256 via Google's published JWKS).
 * Requires ZERO IAM / service account keys — works on every Firebase project
 * including AI Studio Starter Tier projects.
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getFirebaseProjectId } from './config';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface VerifiedFirebaseClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  signInProvider: string;
  name?: string;
  picture?: string;
}

export type VerifyFirebaseResult =
  | { ok: true; claims: VerifiedFirebaseClaims }
  | { ok: false; status: number; code: string; message: string };

/** Quick structural check: is this JWT likely issued by Firebase Secure Token? */
export function isLikelyFirebaseToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { iss?: string };
    return typeof payload.iss === 'string' && payload.iss.startsWith('https://securetoken.google.com/');
  } catch {
    return false;
  }
}

export async function verifyFirebaseIdToken(
  idToken: string,
  opts: { requireEmailVerified?: boolean } = {}
): Promise<VerifyFirebaseResult> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    return {
      ok: false,
      status: 503,
      code: 'FIREBASE_NOT_CONFIGURED',
      message: 'Firebase sign-in is not configured on the server yet.',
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
      code: 'FIREBASE_TOKEN_INVALID',
      message: `Firebase token verification failed: ${reason}`,
    };
  }

  const sub = String(payload.sub || payload.user_id || '');
  const email = String(payload.email || '').toLowerCase();
  if (!sub || !email) {
    return {
      ok: false,
      status: 401,
      code: 'MISSING_IDENTITY_CLAIMS',
      message: 'Firebase token is missing required identity fields.',
    };
  }

  const fbMeta = (payload.firebase && typeof payload.firebase === 'object'
    ? (payload.firebase as { sign_in_provider?: string })
    : {}) as { sign_in_provider?: string };
  const signInProvider = String(fbMeta.sign_in_provider || 'unknown');
  const emailVerified = payload.email_verified === true;

  // Never allow an explicitly unverified email.
  if (payload.email_verified === false || (opts.requireEmailVerified && !emailVerified)) {
    return {
      ok: false,
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email address from the link we sent to your inbox before signing in.',
    };
  }

  return {
    ok: true,
    claims: {
      sub,
      email,
      emailVerified,
      signInProvider,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    },
  };
}
