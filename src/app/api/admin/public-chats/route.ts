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
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { requireAdminAuth } from '@/lib/admin-access';

function parseDetails(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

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
      }).catch(() => null);
      if (session) {
        const lead = await prisma.visitorLead.findUnique({ where: { sessionId: id } }).catch(() => null);
        return NextResponse.json({ success: true, session, lead });
      }

      // Durable Supabase fallback for single transcript
      if (isSupabaseReady()) {
        const { data: rows } = await supabase
          .from('activity_log')
          .select('id, entity_id, details, created_at')
          .eq('entity_type', 'PUBLIC_CHAT')
          .eq('entity_id', id)
          .order('created_at', { ascending: true })
          .limit(200);

        if (rows && rows.length > 0) {
          const latest = parseDetails(rows[rows.length - 1].details);
          const cap = (latest.captured as Record<string, unknown> | undefined) || {};
          const messages: Array<{ id: string; role: string; content: string; createdAt: string }> = [];
          for (const r of rows) {
            const d = parseDetails(r.details);
            if (d.userMessage) {
              messages.push({ id: `${r.id}-u`, role: 'user', content: String(d.userMessage), createdAt: String(r.created_at) });
            }
            if (d.assistantReply) {
              messages.push({ id: `${r.id}-a`, role: 'assistant', content: String(d.assistantReply), createdAt: String(r.created_at) });
            }
          }
          const hasContact = Boolean(cap.name && (cap.email || cap.phone));
          return NextResponse.json({
            success: true,
            session: {
              id,
              visitorName: cap.name ? String(cap.name) : null,
              visitorEmail: cap.email ? String(cap.email) : null,
              visitorPhone: cap.phone ? String(cap.phone) : null,
              intent: String(cap.intent || 'UNKNOWN'),
              status: hasContact ? 'DETAILS_CAPTURED' : 'ACTIVE',
              messageCount: messages.length,
              pageUrl: String(latest.pageUrl || ''),
              createdAt: rows[0].created_at,
              updatedAt: rows[rows.length - 1].created_at,
              messages,
            },
            lead: {
              id,
              type: String(cap.intent || 'GENERAL'),
              name: cap.name ? String(cap.name) : null,
              email: cap.email ? String(cap.email) : null,
              phone: cap.phone ? String(cap.phone) : null,
              city: cap.city ? String(cap.city) : null,
              details: cap.details ? JSON.stringify(cap.details) : '{}',
              notes: cap.notes ? String(cap.notes) : '',
              status: 'NEW',
            },
          });
        }
      }

      return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    }

    const sessions = await prisma.publicChatSession.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    }).catch(() => []);

    const leads = await prisma.visitorLead.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 200,
    }).catch(() => []);
    const leadBySession = new Map(leads.map((l) => [l.sessionId, l]));

    let rows = sessions.map((s) => {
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

    // Durable Supabase fallback when Prisma has no rows (e.g., DATABASE_URL unset)
    if (rows.length === 0 && isSupabaseReady()) {
      const { data: ledgerRows } = await supabase
        .from('activity_log')
        .select('id, entity_id, details, created_at')
        .eq('entity_type', 'PUBLIC_CHAT')
        .order('created_at', { ascending: false })
        .limit(200);

      const grouped = new Map<string, { firstAt: string; lastAt: string; count: number; latest: Record<string, unknown> }>();
      for (const r of ledgerRows || []) {
        const sid = String(r.entity_id || r.id);
        const existing = grouped.get(sid);
        if (!existing) {
          grouped.set(sid, {
            firstAt: String(r.created_at),
            lastAt: String(r.created_at),
            count: 2,
            latest: parseDetails(r.details),
          });
        } else {
          existing.firstAt = String(r.created_at);
          existing.count += 2;
        }
      }

      rows = Array.from(grouped.entries()).map(([sid, info]) => {
        const cap = (info.latest.captured as Record<string, unknown> | undefined) || {};
        const name = cap.name ? String(cap.name) : null;
        const email = cap.email ? String(cap.email) : null;
        const phone = cap.phone ? String(cap.phone) : null;
        return {
          id: sid,
          visitorName: name,
          visitorEmail: email,
          visitorPhone: phone,
          intent: String(cap.intent || 'UNKNOWN'),
          status: name && (email || phone) ? 'DETAILS_CAPTURED' : 'ACTIVE',
          messageCount: info.count,
          pageUrl: String(info.latest.pageUrl || ''),
          lastMessage: String(info.latest.userMessage || info.latest.assistantReply || '').slice(0, 140),
          createdAt: info.firstAt as unknown as Date,
          updatedAt: info.lastAt as unknown as Date,
          leadStatus: 'NEW',
        };
      });
    }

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
