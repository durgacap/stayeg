/**
 * POST /api/auth/verify-email
 *
 * Verifies a user's email using a token.
 * On success, marks the user as verified in the database.
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token } = body;

    if (!token) {
      return NextResponse.json({ error: 'Verification token is required' }, { status: 400 });
    }

    // Verify the token
    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired verification token' }, { status: 401 });
    }

    // Check if this is a verification token (has type claim)
    if ((payload as Record<string, unknown>).type !== 'email_verification') {
      return NextResponse.json({ error: 'Invalid token type' }, { status: 400 });
    }

    // Mark user as verified
    const { error } = await supabase
      .from('users')
      .update({ is_verified: true, updated_at: new Date().toISOString() })
      .eq('id', payload.userId);

    if (error) {
      console.error('Email verification error:', error.message);
      return NextResponse.json({ error: 'Failed to verify email' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Email verified successfully' });
  } catch (error) {
    console.error('POST /api/auth/verify-email error:', error);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}
