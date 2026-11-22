import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { blacklistToken } from '@/lib/token-blacklist';

// POST /api/auth/logout — Invalidate the current JWT token
// (v2.1: blacklist moved to shared lib so requireSession actually consults it)
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireSession(request);

    // Even if auth fails, return success so logout always works
    if ('error' in authResult) {
      return NextResponse.json({ success: true });
    }

    // Add token to blacklist with 24h expiry (JWT lifetime is 7d — the entry
    // is kept for 7d+1h to cover the full remaining token lifetime)
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      blacklistToken(token, Date.now() + 7 * 24 * 3600 * 1000 + 3600 * 1000);
    }

    return NextResponse.json({ success: true });
  } catch {
    // Always return success on logout
    return NextResponse.json({ success: true });
  }
}
