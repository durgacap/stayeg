/**
 * POST /api/admin/auth/login — dedicated StayEg admin login.
 *
 * EMAIL + PASSWORD ONLY. No OTP exists anywhere on this path.
 * The main admin (founder) self-seeds on first use:
 *   Email: durgabizmeals@gmail.com  (password lives only in admin-access.ts)
 *
 * Body: { adminId, password }  (adminId = the admin email)
 * Returns the StayEg JWT (role ADMIN) + user — same shape as /api/auth/login
 * so the app store can take over and land on ADMIN_DASHBOARD.
 */

import { NextRequest, NextResponse } from 'next/server';
import { adminLogin } from '@/lib/admin-access';
import { signToken } from '@/lib/jwt';
import { authRateLimit } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  try {
    const limited = authRateLimit(request);
    if (limited) return limited;

    const body = await request.json().catch(() => null);
    const adminId = String(body?.adminId || body?.identifier || body?.username || '').trim();
    const password = String(body?.password || '');

    const result = await adminLogin(adminId, password);
    if (!result.ok || !result.user) {
      return NextResponse.json(
        { error: result.message || 'Admin login failed', code: result.code },
        { status: result.status }
      );
    }

    const token = await signToken({
      userId: String(result.user.id),
      email: String(result.user.email || ''),
      role: 'ADMIN',
    });

    return NextResponse.json({
      user: result.user,
      token,
      username: String(body?.adminId || '').trim(),
      passwordOnly: true,
    });
  } catch (error) {
    console.error('POST /api/admin/auth/login error:', error);
    return NextResponse.json({ error: 'Admin login failed' }, { status: 500 });
  }
}
