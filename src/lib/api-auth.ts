/**
 * API route auth middleware — StayEg v2 (JWT-based + role enforcement).
 *
 * Authentication is via JWT Bearer token only:
 *   Authorization: Bearer <token>
 *
 * SECURITY NOTE: The legacy x-user-email header and atob-based helpers
 * have been removed. All API routes must use JWT tokens issued by the
 * server. The ADMIN_SECRET is also required via environment variables —
 * no hardcoded fallbacks.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifyToken, extractToken, type TokenPayload } from '@/lib/jwt';

// ============================
// Types
// ============================

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  is_verified?: boolean;
  is_approved?: boolean;
  name?: string;
}

export type AuthResult =
  | { error: NextResponse }
  | { user: AuthenticatedUser };

// ============================
// Admin secret validation
// ============================

/**
 * Server-to-server + admin-JWT gate for the sensitive admin routes.
 *
 * TWO accepted paths (everything else is rejected):
 *   1. A Bearer JWT belonging to an approved role='ADMIN' user — used by the
 *      admin dashboard UI. Clients must NEVER embed the secret.
 *   2. `x-admin-secret` header equal to process.env.ADMIN_SECRET — used ONLY
 *      by server-to-server callers on this machine (cron, setup tooling).
 *      The value was ROTATED after it leaked through a client bundle, so the
 *      old hardcoded value no longer works anywhere.
 */
export async function requireAdminSecret(request: NextRequest): Promise<NextResponse | null> {
  // Path 1: a real admin session (dashboard UI)
  const token = extractToken(request.headers.get('authorization'));
  if (token) {
    const payload: TokenPayload | null = await verifyToken(token);
    if (payload) {
      const { data: user } = await supabase
        .from('users')
        .select('id, email, role, is_approved')
        .eq('id', payload.userId)
        .limit(1)
        .single();
      if (user && user.role === 'ADMIN' && user.is_approved !== false) {
        return null; // approved admin session
      }
    }
  }

  // Path 2: platform secret (server-to-server only)
  const ADMIN_SECRET = process.env.ADMIN_SECRET;
  if (!ADMIN_SECRET) {
    // Fail closed: if the env var is missing, only JWT admins are allowed.
    console.error('ADMIN_SECRET environment variable is not set. Secret-based admin endpoints are disabled.');
    return NextResponse.json(
      { error: 'Server misconfigured: admin authentication is unavailable' },
      { status: 500 }
    );
  }

  const providedSecret = request.headers.get('x-admin-secret');
  if (!providedSecret || providedSecret !== ADMIN_SECRET) {
    return NextResponse.json(
      { error: 'Forbidden: Invalid or missing admin credentials' },
      { status: 401 }
    );
  }
  return null;
}

// ============================
// JWT-based auth (v2 — primary)
// ============================

/**
 * Authenticate a request using JWT Bearer token.
 *
 * Returns the authenticated user or an error response.
 */
export async function requireSession(
  request: NextRequest
): Promise<AuthResult> {
  // --- JWT Bearer token ---
  const authHeader = request.headers.get('authorization');
  const token = extractToken(authHeader);

  if (token) {
    const payload: TokenPayload | null = await verifyToken(token);
    if (payload) {
      // SECURITY FIX (v2.1): consult the logout blacklist — POST /api/auth/logout
      // writes revoked tokens here; previously the blacklist was write-only so
      // "logged out" tokens stayed valid for their full 7-day lifetime.
      const { isTokenBlacklisted } = await import('@/lib/token-blacklist');
      if (isTokenBlacklisted(token)) {
        return {
          error: NextResponse.json(
            { error: 'Session revoked: token was logged out' },
            { status: 401 }
          ),
        };
      }

      // Fetch latest user data from DB to get is_approved, is_verified etc.
      const { data: user, error } = await supabase
        .from('users')
        .select('id, email, role, is_verified, is_approved, name')
        .eq('id', payload.userId)
        .limit(1)
        .single();

      if (!error && user) {
        return {
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
            is_verified: user.is_verified,
            is_approved: user.is_approved,
            name: user.name,
          },
        };
      }
    }
  }

  return {
    error: NextResponse.json(
      { error: 'Authentication required: provide a valid Bearer token' },
      { status: 401 }
    ),
  };
}

/**
 * Authenticate + enforce role check.
 * Returns error if user doesn't have one of the allowed roles.
 */
export async function requireSessionWithRole(
  request: NextRequest,
  allowedRoles: string[]
): Promise<AuthResult> {
  const result = await requireSession(request);

  if ('error' in result) return result;

  if (!allowedRoles.includes(result.user.role)) {
    return {
      error: NextResponse.json(
        { error: `Forbidden: requires ${allowedRoles.join(' or ')} role` },
        { status: 403 }
      ),
    };
  }

  return result;
}

/**
 * Authenticate + ensure user owns the requested resource.
 * Checks that the authenticated user's ID matches the provided ownerId.
 */
export async function requireResourceOwner(
  request: NextRequest,
  ownerId: string
): Promise<AuthResult> {
  const result = await requireSession(request);

  if ('error' in result) return result;

  // Admin can access any resource
  if (result.user.role === 'ADMIN') return result;

  if (result.user.id !== ownerId) {
    return {
      error: NextResponse.json(
        { error: 'Forbidden: you do not own this resource' },
        { status: 403 }
      ),
    };
  }

  return result;
}

/**
 * SECURITY FIX (v2.1) — PG-level ownership guard (v2.1 activation of the
 * previously-dead requireResourceOwner pattern for pg-scoped resources).
 *
 * Verifies the authenticated user (OWNER/ADMIN) owns the given PG.
 * Returns null when access is allowed; otherwise an error NextResponse.
 *
 * Usage in routes:
 *   const deny = await assertPgOwnership(request, pgId, ['OWNER','ADMIN']);
 *   if (deny) return deny;
 */
export async function assertPgOwnership(
  request: NextRequest,
  pgId: string,
  roles: string[] = ['OWNER', 'ADMIN']
): Promise<NextResponse | null> {
  const authResult = await requireSessionWithRole(request, roles);
  if ('error' in authResult) return authResult.error;

  if (authResult.user.role === 'ADMIN') return null;

  const { supabase } = await import('@/lib/supabase');
  const { data } = await supabase
    .from('pgs')
    .select('id,owner_id')
    .eq('id', pgId)
    .limit(1);

  if (!data?.[0]) {
    return NextResponse.json({ error: 'PG not found' }, { status: 404 });
  }
  if (data[0].owner_id !== authResult.user.id) {
    return NextResponse.json(
      { error: 'Forbidden: you can only manage resources of your own PGs' },
      { status: 403 }
    );
  }
  return null;
}

// ============================
// Rate limiting
// ============================

const _rateLimitMap = new Map<string, { count: number; resetTime: number }>();

export function authRateLimit(request: NextRequest): NextResponse | null {
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxRequests = 10;

  let entry = _rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    entry = { count: 0, resetTime: now + windowMs };
    _rateLimitMap.set(ip, entry);
  }

  entry.count++;
  if (entry.count > maxRequests) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429 }
    );
  }

  return null;
}
