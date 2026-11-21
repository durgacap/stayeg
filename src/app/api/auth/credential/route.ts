/**
 * GET /api/auth/credential
 *
 * Account credential status + availability checks for the auth UI.
 *
 *   ?identifier=<user-id-or-email>
 *       -> { exists, hasPassword, username?, maskedEmail? }
 *          Used by the login page to guide users (password vs OTP).
 *
 *   ?check=username&value=<user-id>
 *       -> { available: boolean, error?: string }
 *          Used live during signup while the user types their User ID.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import {
  validateUsername,
  isUsernameAvailable,
  findEmailByUsername,
  findAuthUserByEmail,
  getUserCredentials,
} from '@/lib/supabase-auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const check = searchParams.get('check');
    const value = (searchParams.get('value') || '').trim();

    /* ── Signup: live username availability ── */
    if (check === 'username') {
      if (!value) {
        return NextResponse.json({ available: false, error: 'Enter a User ID' });
      }
      const v = validateUsername(value);
      if (!v.ok) {
        return NextResponse.json({ available: false, error: v.message });
      }
      const available = await isUsernameAvailable(value);
      return NextResponse.json({
        available,
        error: available ? '' : 'That User ID is already taken',
      });
    }

    /* ── Login: credential status for an identifier ── */
    const identifier = (searchParams.get('identifier') || '').trim();
    if (!identifier) {
      return NextResponse.json({ error: 'identifier is required' }, { status: 400 });
    }

    let email = '';
    if (identifier.includes('@') && EMAIL_RE.test(identifier)) {
      email = identifier.toLowerCase();
    } else {
      email = (await findEmailByUsername(identifier)) || '';
    }

    if (!email) {
      return NextResponse.json({ exists: false, hasPassword: false });
    }

    const { data: users } = await supabase
      .from('users')
      .select('id,email')
      .eq('email', email)
      .limit(1);

    if (!users || users.length === 0) {
      return NextResponse.json({ exists: false, hasPassword: false });
    }

    const appUser = users[0];
    const creds = await getUserCredentials(appUser.id);
    const authUser = await findAuthUserByEmail(email);
    const hasPassword = !!authUser && authUser.email_confirmed;

    // Mask email for display: vi****@gmail.com
    const [local, domain] = email.split('@');
    const maskedEmail = local.length > 2
      ? `${local.slice(0, 2)}${'*'.repeat(Math.max(local.length - 2, 2))}@${domain}`
      : `${local[0] || ''}**@${domain}`;

    return NextResponse.json({
      exists: true,
      hasPassword,
      username: creds?.username || undefined,
      maskedEmail,
    });
  } catch (error) {
    console.error('GET /api/auth/credential error:', error);
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });
  }
}
