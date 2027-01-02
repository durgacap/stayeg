/**
 * Per-request AsyncLocalStorage carrying the verified caller's Firebase ID token.
 * Enables server-side AI Team, Ops Engine, and HQ Ledger modules to call the
 * Firestore REST API v1 using the END-USER's token (enforced by firestore.rules),
 * with zero IAM or service-account keys needed.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextRequest } from 'next/server';
import { verifyFirebaseIdToken, isLikelyFirebaseToken } from './auth-verify';

export interface FirebaseRequestContext {
  idToken?: string;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  signInProvider?: string;
}

const storage = new AsyncLocalStorage<FirebaseRequestContext>();

export function getFirebaseRequestContext(): FirebaseRequestContext {
  return storage.getStore() ?? {};
}

export function extractFirebaseTokenFromRequest(request: NextRequest): string | null {
  const dedicated = request.headers.get('x-firebase-id-token')?.trim();
  if (dedicated) return dedicated;
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const candidate = authHeader.slice(7).trim();
    if (isLikelyFirebaseToken(candidate)) return candidate;
  }
  return null;
}

/**
 * Verify any Firebase ID token present on the incoming request and run `fn`
 * inside that context. Never throws on missing token (routes keep their own
 * authorization gates).
 */
export async function withFirebaseRequestContext<T>(
  request: NextRequest,
  fn: () => Promise<T>
): Promise<T> {
  const rawToken = extractFirebaseTokenFromRequest(request);
  if (!rawToken) {
    return storage.run({}, fn);
  }
  const verdict = await verifyFirebaseIdToken(rawToken);
  if (!verdict.ok) {
    return storage.run({}, fn);
  }
  return storage.run(
    {
      idToken: rawToken,
      uid: verdict.claims.sub,
      email: verdict.claims.email,
      emailVerified: verdict.claims.emailVerified,
      signInProvider: verdict.claims.signInProvider,
    },
    fn
  );
}
