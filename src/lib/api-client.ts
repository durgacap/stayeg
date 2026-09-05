/**
 * Authenticated API client for the StayEg frontend — v2.
 * 
 * Supports JWT Bearer token authentication (preferred)
 * and falls back to x-user-email header for backward compatibility.
 * 
 * JWT token is stored in a SEPARATE localStorage key to avoid
 * being overwritten by Zustand's persist middleware.
 */

import { verifyTokenClient } from '@/lib/jwt';

// IMPORTANT: Use a separate key from Zustand persist!
// Zustand persist writes to 'stayeg-auth-storage' and overwrites the entire object.
// We store the JWT token in its own key to prevent it from being wiped.
const TOKEN_KEY = 'stayeg-jwt-token';
const AUTH_STORAGE_KEY = 'stayeg-auth-storage';

function getPersistedAuth(): { email: string | null; token: string | null } {
  if (typeof window === 'undefined') return { email: null, token: null };
  try {
    // 1. Read JWT token from its own dedicated key
    const token = localStorage.getItem(TOKEN_KEY);

    if (token) {
      // Validate the token is still valid (client-safe decode, no crypto)
      const payload = verifyTokenClient(token);
      if (payload) {
        return { email: payload.email, token };
      }
      // Token expired or invalid — clear it
      localStorage.removeItem(TOKEN_KEY);
    }

    // Legacy fallback: read email from Zustand persisted state
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const email = parsed?.state?.currentUser?.email || null;
        return { email, token: null };
      }
    } catch {
      // ignore
    }

    return { email: null, token: null };
  } catch {
    return { email: null, token: null };
  }
}

/**
 * Save a JWT token to localStorage for persistence across page loads.
 * Uses a SEPARATE key from Zustand persist to avoid being overwritten.
 */
export function saveAuthToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Silently fail
  }
}

/**
 * Clear the stored JWT token on logout.
 */
export function clearAuthToken(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Silently fail
  }
}

/**
 * Check if a valid (non-expired) JWT token exists in storage.
 */
export function hasValidToken(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return false;
    const payload = verifyTokenClient(token);
    return payload !== null;
  } catch {
    return false;
  }
}

/**
 * Check if the app is running in demo mode (Quick Demo login).
 * In demo mode, API calls are expected to fail and should be handled gracefully.
 */
export function isDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('stayeg-demo-mode') === 'true';
}

/**
 * Wrapper around `fetch` that injects authentication headers:
 * - Authorization: Bearer <jwt> (if token available)
 *
 * Also handles 401 responses by auto-logging out the user
 * (expired or invalid JWT token).
 *
 * In demo mode, 401 responses do NOT trigger auto-logout.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  const { token } = getPersistedAuth();
  const demo = isDemoMode();

  // JWT Bearer token
  if (token && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${token}`);
  }

  // In demo mode with no token, return a synthetic 200 with empty JSON array
  // to avoid unnecessary network calls that will fail anyway.
  if (demo && !token) {
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const response = await fetch(input, { ...init, headers });

  // Auto-logout on 401 — expired or invalid JWT token
  // But NOT in demo mode (where 401 is expected since there's no real auth)
  if (response.status === 401 && !demo) {
    // Only trigger logout if the request was authenticated (had a token)
    if (token) {
      clearAuthToken();
      // Dispatch a custom event so the app can react without importing the store
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('stayeg:auth-expired'));
      }
    }
  }

  return response;
}
