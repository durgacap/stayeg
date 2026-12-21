/**
 * /api/admin/accounts — admin account management (MAIN ADMIN only).
 *
 * GET                        → list admin accounts
 * POST   { username, name, password }            → create an admin manually
 * PATCH  { adminId, action: 'reset-password'|'disable'|'enable', password? }
 * DELETE ?adminId=...                            → remove an admin
 *
 * Auth: x-admin-secret header OR Bearer JWT of the MAIN ADMIN.
 * Admins created by the main admin cannot manage other admins.
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  requireAdminAuth,
  listAdminAccounts,
  createAdminAccount,
  deleteAdminAccount,
  setAdminAccountStatus,
  resetAdminPassword,
  MAIN_ADMIN_EMAIL,
  isMainAdminEmail,
} from '@/lib/admin-access';

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const admins = await listAdminAccounts();
  const rows = admins.map((a) => {
    const email = String(a.email || '');
    return {
      id: String(a.id),
      name: String(a.name || ''),
      email,
      isMainAdmin: isMainAdminEmail(email),
      active: a.is_approved !== false,
      createdAt: a.created_at,
    };
  });

  return NextResponse.json({
    admins: rows,
    mainAdminEmail: MAIN_ADMIN_EMAIL,
    canManage: auth.isMainAdmin,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminAuth(request, { manageAccounts: true });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const email = String(body?.email || '').trim();
  const name = String(body?.name || '').trim();
  const password = String(body?.password || '');

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }

  const result = await createAdminAccount({ email, name, password });
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, message: result.message, admin: result.user });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminAuth(request, { manageAccounts: true });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const adminId = String(body?.adminId || '');
  const action = String(body?.action || '');
  if (!adminId || !action) {
    return NextResponse.json({ error: 'adminId and action are required' }, { status: 400 });
  }

  let result: { ok: boolean; message: string };
  if (action === 'reset-password') {
    result = await resetAdminPassword(adminId, String(body?.password || ''));
  } else if (action === 'disable') {
    result = await setAdminAccountStatus(adminId, false);
  } else if (action === 'enable') {
    result = await setAdminAccountStatus(adminId, true);
  } else {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, message: result.message });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminAuth(request, { manageAccounts: true });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const adminId = new URL(request.url).searchParams.get('adminId') || '';
  if (!adminId) {
    return NextResponse.json({ error: 'adminId is required' }, { status: 400 });
  }

  const result = await deleteAdminAccount(adminId);
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, message: result.message });
}
