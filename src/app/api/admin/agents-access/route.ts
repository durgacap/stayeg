/**
 * /api/admin/agents-access — AI agents access control (main admin switches).
 *
 * GET   → current flags { master, ai_team, chat, voice, telegram }
 * PUT   { master?, ai_team?, chat?, voice?, telegram? } → save flags
 *
 * Auth: x-admin-secret header OR Bearer JWT with role='ADMIN'.
 * Saving is restricted to the MAIN ADMIN (or the platform secret).
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import {
  requireAdminAuth,
  getAgentAccess,
  setAgentAccess,
  type AgentAccessFlags,
} from '@/lib/admin-access';

const BOOL_KEYS: (keyof Omit<AgentAccessFlags, never>)[] = [
  'master', 'ai_team', 'chat', 'voice', 'telegram',
];

async function _GETHandler(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }
  const flags = await getAgentAccess(true);
  return NextResponse.json({ flags, canManage: auth.isMainAdmin });
}

async function _PUTHandler(request: NextRequest) {
  const auth = await requireAdminAuth(request, { manageAccounts: true });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const patch: Partial<AgentAccessFlags> = {};
  for (const key of BOOL_KEYS) {
    const v = (body as Record<string, unknown> | null)?.[key];
    if (typeof v === 'boolean') patch[key] = v;
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nothing to update — send boolean flags' }, { status: 400 });
  }

  const flags = await setAgentAccess(patch, { id: auth.userId || 'main-admin', name: 'Main Admin' });
  return NextResponse.json({ success: true, flags });
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function PUT(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PUTHandler(request));
}
