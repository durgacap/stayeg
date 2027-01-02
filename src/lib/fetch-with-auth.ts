'use client';

/**
 * Authenticated fetch wrapper for client-side API calls.
 * - `Authorization: Bearer <token>`: StayEg JWT for main Supabase routes.
 * - `X-Firebase-Id-Token: <idToken>`: Verified Firebase ID token forwarded to
 *   Firestore REST API v1 on AI Team, Company OS, and HQ routes.
 */
type FirebaseTokenGetter = () => Promise<string | null>;
let _firebaseTokenGetter: FirebaseTokenGetter | null = null;
let _cachedFirebaseToken: string | null = null;

export function registerFirebaseTokenGetter(getter: FirebaseTokenGetter | null): void {
  _firebaseTokenGetter = getter;
}

export function setFirebaseIdToken(token: string | null): void {
  _cachedFirebaseToken = token;
}

export function authHeaders(): Record<string, string> {
  let token: string | null = null;

  try {
    if (typeof window !== 'undefined') {
      // The app store saves the JWT under stayeg-jwt-token (api-client.ts).
      // The old stayeg_auth_token key is kept as a legacy fallback.
      token = localStorage.getItem('stayeg-jwt-token') || localStorage.getItem('stayeg_auth_token');
    }
  } catch {
    // SSR or restricted context — no token available
  }

  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(_cachedFirebaseToken ? { 'X-Firebase-Id-Token': _cachedFirebaseToken } : {}),
  };
}

/**
 * Convenience wrapper around fetch() that adds auth headers (including a fresh
 * Firebase ID token when the user is signed into Firebase Auth).
 * Usage: authFetch('/api/bookings', { method: 'POST', body: ... })
 */
export async function getFreshFirebaseIdToken(): Promise<string | null> {
  let fbToken = _cachedFirebaseToken;
  if (_firebaseTokenGetter) {
    try {
      const fresh = await _firebaseTokenGetter();
      if (fresh) {
        fbToken = fresh;
        _cachedFirebaseToken = fresh;
      }
    } catch {
      // Keep cached token (if any) rather than breaking the request
    }
  }
  return fbToken;
}

export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const fbToken = await getFreshFirebaseIdToken();

  const baseHeaders = authHeaders();
  if (fbToken) baseHeaders['X-Firebase-Id-Token'] = fbToken;

  const headers = {
    ...baseHeaders,
    // Allow caller to override Content-Type (e.g. for FormData)
    ...(options.headers instanceof Headers
      ? Object.fromEntries(options.headers.entries())
      : typeof options.headers === 'object'
        ? (options.headers as Record<string, string>)
        : {}),
  };

  return fetch(url, { ...options, headers });
}

/**
 * Get the current JWT token from localStorage.
 * Returns null if not available.
 */
export function getStoredToken(): string | null {
  try {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('stayeg-jwt-token') || localStorage.getItem('stayeg_auth_token');
    }
  } catch {}
  return null;
}

/**
 * Store a JWT token in localStorage.
 */
export function setStoredToken(token: string): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('stayeg-jwt-token', token);
    }
  } catch {}
}

/**
 * Remove the stored JWT token (on logout).
 */
export function clearStoredToken(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('stayeg-jwt-token');
      localStorage.removeItem('stayeg_auth_token');
    }
  } catch {}
}
