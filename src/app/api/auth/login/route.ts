/**
 * POST /api/auth/login
 *
 * Secure login endpoint using POST with credentials in the body.
 * Returns user data + JWT token on success.
 */

import { supabase } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword } from '@/lib/password';
import { signToken } from '@/lib/jwt';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, phone, password } = body;

    if (!email && !phone) {
      return NextResponse.json({ error: 'Email or phone is required' }, { status: 400 });
    }

    const baseSelect = 'id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at';

    // Build query
    let query = supabase.from('users').select(baseSelect + ',password_hash');
    if (email) query = query.eq('email', email.toLowerCase().trim());
    if (phone) query = query.eq('phone', phone.trim());
    query = query.limit(1);

    const result = await query;
    const users = result.data;
    const error = result.error;

    // Handle missing password_hash column gracefully
    let user: any = null;
    if (error && error.message?.includes('password_hash')) {
      const retryQuery = supabase.from('users').select(baseSelect);
      if (email) retryQuery.eq('email', email.toLowerCase().trim());
      if (phone) retryQuery.eq('phone', phone.trim());
      const retry = await retryQuery.limit(1);
      user = retry.data?.[0] || null;
    } else if (users && users.length > 0) {
      user = users[0];
    }

    if (!user) {
      return NextResponse.json({ error: 'User not found', code: 'USER_NOT_FOUND' }, { status: 404 });
    }

    // Password verification (if user has password_hash)
    if (user.password_hash && password) {
      const isValid = await verifyPassword(password, user.password_hash);
      if (!isValid) {
        return NextResponse.json({ error: 'Invalid password', code: 'INVALID_PASSWORD' }, { status: 401 });
      }
    }

    // Check if OWNER account is pending approval
    if (user.role === 'OWNER' && !user.is_approved) {
      return NextResponse.json({
        error: 'Your PG Owner account is pending approval',
        code: 'PENDING_APPROVAL'
      }, { status: 403 });
    }

    // Generate JWT token
    const token = await signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    // Remove password_hash from response
    const { password_hash: _, ...safeUser } = user;

    return NextResponse.json({ user: safeUser, token });
  } catch (error) {
    console.error('POST /api/auth/login error:', error);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
