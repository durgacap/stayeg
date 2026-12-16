/**
 * GET /api/admin/auth/session — verify the current admin session.
 *
 * Requires a Bearer JWT with role='ADMIN'. Used by the admin dashboard gate
 * to decide between rendering the dashboard and the dedicated admin login.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifyToken, extractToken } from '@/lib/jwt';
import { MAIN_ADMIN_USERNAME, isMainAdminEmail } from '@/lib/admin-access';

export async function GET(request: NextRequest) {
  try {
    const token = extractToken(request.headers.get('authorization'));
    if (!token) {
      return NextResponse.json({ error: 'Admin session required' }, { status: 401 });
    }
    const payload = await verifyToken(token);
    if (!payload) {
      return NextResponse.json({ error: 'Session expired' }, { status: 401 });
    }

    const { data } = await supabase
      .from('users')
      .select('id,name,email,phone,role,avatar,gender,is_verified,is_approved,city,occupation,bio,created_at')
      .eq('id', payload.userId)
      .limit(1);

    const user = data?.[0];
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Not an admin session' }, { status: 401 });
    }
    if (user.is_approved === false) {
      return NextResponse.json({ error: 'This admin account has been disabled by the main admin' }, { status: 403 });
    }

    return NextResponse.json({
      user,
      isMainAdmin: isMainAdminEmail(String(user.email)),
      mainAdminUsername: MAIN_ADMIN_USERNAME,
      passwordOnly: true,
    });
  } catch (error) {
    console.error('GET /api/admin/auth/session error:', error);
    return NextResponse.json({ error: 'Session check failed' }, { status: 500 });
  }
}
