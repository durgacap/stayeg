import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';

// In-memory token blacklist with expiry
const tokenBlacklist = new Map<string, number>(); // token -> expiry timestamp

// Clean expired tokens periodically
if (typeof globalThis.tokenCleanup === 'undefined') {
  globalThis.tokenCleanup = setInterval(() => {
    const now = Date.now();
    for (const [token, expiry] of tokenBlacklist) {
      if (expiry < now) tokenBlacklist.delete(token);
    }
  }, 60000); // Clean every minute
}

// POST /api/auth/logout — Invalidate the current JWT token
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);

    // Even if auth fails, return success so logout always works
    if ('error' in authResult) {
      return NextResponse.json({ success: true });
    }

    // Add token to blacklist with 24h expiry
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      tokenBlacklist.set(token, Date.now() + 86400000); // 24 hours
    }

    return NextResponse.json({ success: true });
  } catch {
    // Always return success on logout
    return NextResponse.json({ success: true });
  }
}
