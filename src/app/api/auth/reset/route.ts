import { supabase, isSupabaseReady } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, isPasswordStrong, generateResetToken } from '@/lib/auth';
import { sanitizeEmail, securityLog } from '@/lib/security';
import { authRateLimit } from '@/lib/api-auth';
import crypto from 'crypto';

/**
 * POST /api/auth/reset
 *
 * Two actions:
 *   { action: 'request', email }  — Generate a reset token
 *   { action: 'confirm', email, token, newPassword } — Verify token and set new password
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseReady()) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
  }

  // Rate limit password reset attempts
  const rateLimitResponse = authRateLimit(request);
  if (rateLimitResponse) return rateLimitResponse;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { action } = body as { action: string };

  if (action === 'request') {
    return handleRequest(body);
  }

  if (action === 'confirm') {
    return handleConfirm(body);
  }

  return NextResponse.json({ error: 'Invalid action. Use "request" or "confirm".' }, { status: 400 });
}

// ---------------------------------------------------------------------------
// Step 1: Request password reset
// ---------------------------------------------------------------------------

async function handleRequest(body: Record<string, unknown>) {
  const { email } = body as { email?: string };

  const sanitizedEmail = sanitizeEmail(email);
  if (!sanitizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitizedEmail)) {
    return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
  }

  // Look up user
  const { data: user, error: fetchError } = await supabase
    .from('users')
    .select('id, email, name')
    .eq('email', sanitizedEmail)
    .maybeSingle();

  if (fetchError) {
    securityLog.error('Reset request error', { message: fetchError.message });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }

  // Always return success even if user not found (prevents email enumeration)
  if (!user) {
    return NextResponse.json({ success: true, message: 'If an account exists with this email, a reset token has been generated.' });
  }

  // Generate reset token
  const resetToken = generateResetToken();
  const resetExpires = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 minutes

  const { error: updateError } = await supabase
    .from('users')
    .update({
      reset_token: resetToken,
      reset_token_expires: resetExpires,
    })
    .eq('id', user.id);

  if (updateError) {
    const msg = (updateError.message || '').toLowerCase();
    if (msg.includes('reset_token')) {
      return NextResponse.json(
        { error: 'Database migration needed. Please re-run database setup.', code: 'MIGRATION_NEEDED' },
        { status: 500 }
      );
    }
    securityLog.error('Failed to store reset token', { message: updateError.message });
    return NextResponse.json({ error: 'Failed to generate reset token. Please try again.' }, { status: 500 });
  }

  securityLog.audit('Password reset requested', { userId: user.id, email: sanitizedEmail });

  return NextResponse.json({
    success: true,
    message: 'If an account exists with this email, a password reset link has been sent.',
    expiresIn: '30 minutes',
  });
}

// ---------------------------------------------------------------------------
// Step 2: Confirm password reset
// ---------------------------------------------------------------------------

async function handleConfirm(body: Record<string, unknown>) {
  const { email, token, newPassword } = body as {
    email?: string;
    token?: string;
    newPassword?: string;
  };

  if (!email || typeof email !== 'string') {
    return NextResponse.json({ error: 'Email is required' }, { status: 400 });
  }
  if (!token || typeof token !== 'string') {
    return NextResponse.json({ error: 'Reset token is required' }, { status: 400 });
  }
  if (!newPassword || typeof newPassword !== 'string') {
    return NextResponse.json({ error: 'New password is required' }, { status: 400 });
  }

  const strengthCheck = isPasswordStrong(newPassword);
  if (!strengthCheck.ok) {
    return NextResponse.json({ error: strengthCheck.message }, { status: 400 });
  }

  const sanitizedEmail = sanitizeEmail(email);

  const { data: user, error: fetchError } = await supabase
    .from('users')
    .select('id, email, reset_token, reset_token_expires')
    .eq('email', sanitizedEmail)
    .maybeSingle();

  if (fetchError) {
    securityLog.error('Reset confirm error', { message: fetchError.message });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }

  if (!user) {
    return NextResponse.json({ error: 'No account found with this email.' }, { status: 404 });
  }

  const storedBuf = Buffer.from(String(user.reset_token || ''), 'utf8');
  const providedBuf = Buffer.from(String(token), 'utf8');
  const tokenMatches =
    storedBuf.length > 0 &&
    storedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(storedBuf, providedBuf);
  if (!tokenMatches) {
    securityLog.audit('Invalid reset token attempt', { email: sanitizedEmail });
    return NextResponse.json({ error: 'Invalid reset token. Please request a new one.' }, { status: 401 });
  }

  if (user.reset_token_expires && new Date(user.reset_token_expires) < new Date()) {
    return NextResponse.json({ error: 'Reset token has expired. Please request a new one.' }, { status: 410 });
  }

  const passwordHash = await hashPassword(newPassword);

  const { error: updateError } = await supabase
    .from('users')
    .update({
      password_hash: passwordHash,
      reset_token: null,
      reset_token_expires: null,
    })
    .eq('id', user.id);

  if (updateError) {
    securityLog.error('Failed to update password', { message: updateError.message });
    return NextResponse.json({ error: 'Failed to update password. Please try again.' }, { status: 500 });
  }

  securityLog.audit('Password reset completed', { userId: user.id, email: sanitizedEmail });

  return NextResponse.json({ success: true, message: 'Password updated successfully. Please sign in with your new password.' });
}
