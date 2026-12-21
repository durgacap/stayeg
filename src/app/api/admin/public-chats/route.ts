/**
 * /api/admin/public-chats — every chat recorded from the public assistant.
 *
 * GET              → sessions (newest first) + captured lead summary + counts
 * GET ?id=<id>     → full transcript of one session + its lead
 *
 * Auth: admin JWT session ONLY (requireAdminAuth). The founder reads
 * exactly who chatted with the public assistant and what was collected.
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminAuth } from '@/lib/admin-access';

export async function GET(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const id = new URL(request.url).searchParams.get('id');

    if (id) {
      const session = await prisma.publicChatSession.findUnique({
        where: { id },
        include: {
          messages: { orderBy: { createdAt: 'asc' }, take: 200 },
        },
      });
      if (!session) {
        return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
      }
      const lead = await prisma.visitorLead.findUnique({ where: { sessionId: id } });
      return NextResponse.json({ success: true, session, lead });
    }

    const sessions = await prisma.publicChatSession.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const leads = await prisma.visitorLead.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    const leadBySession = new Map(leads.map((l) => [l.sessionId, l]));

    const rows = sessions.map((s) => {
      const lead = leadBySession.get(s.id);
      return {
        id: s.id,
        visitorName: s.visitorName || lead?.name || null,
        visitorEmail: s.visitorEmail || lead?.email || null,
        visitorPhone: s.visitorPhone || lead?.phone || null,
        intent: s.intent === 'UNKNOWN' ? (lead?.type || 'UNKNOWN') : s.intent,
        status: s.status,
        messageCount: s.messageCount,
        pageUrl: s.pageUrl,
        lastMessage: s.messages[0]?.content?.slice(0, 140) || '',
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        leadStatus: lead?.status || null,
      };
    });

    const counts = {
      total: rows.length,
      tenants: rows.filter((r) => r.intent === 'TENANT').length,
      pgOwners: rows.filter((r) => r.intent === 'PG_OWNER').length,
      jobSeekers: rows.filter((r) => r.intent === 'JOB_SEEKER').length,
      withContact: rows.filter((r) => r.visitorEmail || r.visitorPhone).length,
    };

    return NextResponse.json({ success: true, sessions: rows, counts });
  } catch (error) {
    console.error('GET /api/admin/public-chats error:', error);
    return NextResponse.json({ error: 'Failed to load chats' }, { status: 500 });
  }
}
