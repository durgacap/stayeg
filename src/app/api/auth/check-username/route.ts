/**
 * GET /api/auth/check-username?username=xyz
 *
 * Username (User ID) availability check for the signup form.
 * Returns { available: boolean, error?: string }
 */

import { NextRequest, NextResponse } from 'next/server';
import { validateUsername, isUsernameAvailable } from '@/lib/supabase-auth';

export async function GET(request: NextRequest) {
  try {
    const username = (new URL(request.url).searchParams.get('username') || '').trim();

    const check = validateUsername(username);
    if (!check.ok) {
      return NextResponse.json({ available: false, error: check.message });
    }

    const available = await isUsernameAvailable(username);
    return NextResponse.json({
      available,
      error: available ? undefined : 'That User ID is already taken. Please choose another.',
    });
  } catch {
    return NextResponse.json({ available: true });
  }
}
