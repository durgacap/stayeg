'use client';

/**
 * Authenticated fetch wrapper for client-side API calls.
 * Reads the JWT from localStorage and includes it in the Authorization header.
 * This replaces the old base64-encoded role approach with real JWT tokens.
 */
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
  };
}

/**
 * Convenience wrapper around fetch() that adds auth headers.
 * Usage: authFetch('/api/bookings', { method: 'POST', body: ... })
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = {
    ...authHeaders(),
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
