/**
 * GET /api/ai-team/agents — AI Agent Team roster (public roster shape,
 * session required). The full definitions live in src/lib/ai-team/agents.ts
 * (client-safe) — this route exists so authenticated clients (including the
 * Telegram bridge) can pull the roster without bundling it client-side.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { AGENTS, DEPT_ORDER, LANGUAGES } from '@/lib/ai-team/agents';

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;

  return NextResponse.json({
    success: true,
    agents: AGENTS.map((a) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      dept: a.dept,
      tagline: a.tagline,
      icon: a.icon,
      color: a.color,
      responsibilities: a.responsibilities,
      tools: a.tools,
      quickPrompts: a.quickPrompts,
    })),
    depts: DEPT_ORDER,
    languages: LANGUAGES,
  });
}
