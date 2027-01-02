/**
 * POST /api/public-assistant/chat — the PUBLIC StayEg assistant (visitors).
 *
 * FOUNDER'S RULE (this replaces "simple answering to anyone"):
 *   1. EVERY chat with the public assistant is RECORDED — session + every
 *      message land in SQLite (PublicChatSession / PublicChatMessage), and
 *      the founder reads them inside the dashboard Inbox.
 *   2. The assistant learns WHO the visitor is BEFORE solving: name, email,
 *      phone. Then it classifies the intent:
 *        TENANT      — looking for a PG / room
 *        PG_OWNER    — owns a PG, wants to list it / struggling to manage it
 *        JOB_SEEKER  — wants to join StayEg as an employee (HR agents follow up)
 *        GENERAL     — anything else
 *   3. Intent-specific questions are asked (PG name, rooms, struggles,
 *      reviews for owners; city, budget, move-in for tenants; role, skills,
 *      experience for job seekers) and the structured data is FILLED INTO
 *      THE DATABASE (VisitorLead) so the right team can act on it.
 *   4. Only then does it give simple, honest solutions.
 *
 * No auth (it is public by design), but strictly rate-limited per IP and
 * fully recorded — abuse is visible to the founder in the dashboard.
 *
 * Request:  { sessionId?, message, pageUrl? }
 * Response: { success, sessionId, reply, captured: { name, email, phone, intent } }
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { llmChatComplete } from '@/lib/ai/llm';
import { supabase, isSupabaseReady } from '@/lib/supabase';
import { upsertGuestLead } from '@/lib/backend/activity';

export const maxDuration = 60;

const MAX_MESSAGE_CHARS = 2000;
const HISTORY_WINDOW = 12;
const MAX_TURNS = 60; // hard cap per session

// ── Per-IP rate limit (in-memory, zero cost) ────────────────
const RATE = { windowMs: 10 * 60_000, max: 30 };
const _rate = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = _rate.get(ip);
  if (!entry || now > entry.resetAt) {
    _rate.set(ip, { count: 1, resetAt: now + RATE.windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE.max;
}

// ── Prompts ─────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are the StayEg public assistant on the StayEg website (StayEg is a PG / paying-guest accommodation platform and management system from the BizMeals company, focused on South India — Bangalore first).

YOUR JOB — in strict priority order:
1. LEARN WHO YOU ARE TALKING TO. Before deep answers, politely get the visitor's NAME, EMAIL and PHONE NUMBER. Ask naturally in one short line (example: "Sure — before I help fully, may I know your name and the best phone or email to reach you?"). If they skip a field, ask once more later; if they refuse twice, continue politely without it.
2. UNDERSTAND WHY THEY CAME and classify them:
   - TENANT: searching for a PG / room to stay.
   - PG_OWNER: owns or runs a PG and wants to list it on StayEg or is struggling to manage it.
   - JOB_SEEKER: wants to join StayEg / BizMeals as an employee or agent.
   - GENERAL: anything else (student questions, general info).
3. ASK THE RIGHT QUESTIONS FOR THEIR TYPE (spread naturally across the conversation, 1-2 per reply, never an interrogation form):
   - TENANT: which city/area, monthly budget, move-in date, sharing preference (single/double/triple), food needs, gender preference.
   - PG_OWNER: PG name, city/area, how many rooms/beds, monthly price per bed, how they manage today (notebook, WhatsApp, software?), their BIGGEST STRUGGLES (rent collection, tenant records, food, maintenance, vacancy), how they want to join StayEg, and what tenants say about their PG (reviews).
   - JOB_SEEKER: the role they want (sales, operations, field agent, tech, cook, manager...), skills, years of experience, city, and their phone + email so HR can reach them.
4. THEN give SIMPLE, honest solutions: how StayEg helps tenants find verified PGs, how PG owners get their PG listed and manage tenants/rent/complaints/food in one dashboard, how job seekers' details go straight to the hiring team. Promise only real things. Never invent PG names, prices, availability or salaries.

STYLE: warm, calm, human, South-Indian-friendly English. SHORT replies — 2 to 4 sentences. Plain text only (no markdown, no bullets, no emojis). One topic at a time. You are collecting details AND helping — never make the visitor feel they are filling a form.

The founder (Durga, BizMeals) reads every one of these chats inside the company dashboard, so be truthful and useful.`;

const EXTRACTION_PROMPT = `You are a data-extraction engine. From the chat transcript, extract the visitor's details as PURE JSON only (no markdown fences, no commentary).

Schema:
{
  "name": string|null,
  "email": string|null,
  "phone": string|null,
  "intent": "TENANT"|"PG_OWNER"|"JOB_SEEKER"|"GENERAL",
  "city": string|null,
  "details": object,
  "notes": string
}

Intent-specific "details" fields (include only what is actually known):
- TENANT: area, budgetPerMonth, moveInDate, sharing, foodPreference, genderPreference
- PG_OWNER: pgName, area, totalRooms, pricePerBed, currentManagementMethod, struggles, wantsToJoin, reviewNotes
- JOB_SEEKER: role, skills, experienceYears, preferredLocation

Rules: use null for unknown fields; never invent data; keep the raw wording for struggles and reviews.`;

// ── Helpers ─────────────────────────────────────────────────

const asString = (v: unknown, max = 200): string | null => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
};

function parseJsonLoose(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normaliseIntent(v: unknown): string {
  const s = String(v ?? '').toUpperCase().replace(/[-\s]/g, '_');
  if (['TENANT', 'PG_OWNER', 'JOB_SEEKER', 'GENERAL'].includes(s)) return s;
  if (s.includes('OWNER')) return 'PG_OWNER';
  if (s.includes('JOB') || s.includes('EMPLOY') || s.includes('HIRING')) return 'JOB_SEEKER';
  if (s.includes('TENANT') || s.includes('ROOM') || s.includes('STAY')) return 'TENANT';
  return 'GENERAL';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Merge extracted data into the session + lead (never null-out known values). */
async function persistCaptured(
  sessionId: string,
  extracted: Record<string, unknown>
) {
  const name = asString(extracted.name, 120);
  const emailRaw = asString(extracted.email, 160);
  const email = emailRaw && EMAIL_RE.test(emailRaw) ? emailRaw.toLowerCase() : null;
  const phone = asString(extracted.phone, 24);
  const city = asString(extracted.city, 80);
  const intent = normaliseIntent(extracted.intent);
  const details = extracted.details && typeof extracted.details === 'object'
    ? JSON.stringify(extracted.details).slice(0, 4000)
    : null;
  const notes = asString(extracted.notes, 1500);

  const sessionPatch: Record<string, unknown> = {};
  if (name) sessionPatch.visitorName = name;
  if (email) sessionPatch.visitorEmail = email;
  if (phone) sessionPatch.visitorPhone = phone;
  if (intent) sessionPatch.intent = intent;
  if (name && (email || phone)) sessionPatch.status = 'DETAILS_CAPTURED';

  await prisma.publicChatSession.update({
    where: { id: sessionId },
    data: sessionPatch,
  }).catch(() => null);

  // Upsert the lead — one per session.
  const existing = await prisma.visitorLead.findUnique({ where: { sessionId } }).catch(() => null);
  const mergedDetails = (() => {
    if (!details) return existing?.details || '{}';
    try {
      const base = existing?.details ? (JSON.parse(existing.details) as Record<string, unknown>) : {};
      const next = JSON.parse(details) as Record<string, unknown>;
      return JSON.stringify({ ...base, ...next }).slice(0, 4000);
    } catch {
      return details;
    }
  })();

  if (existing) {
    await prisma.visitorLead.update({
      where: { sessionId },
      data: {
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        ...(city ? { city } : {}),
        ...(details ? { details: mergedDetails } : {}),
        ...(notes ? { notes } : {}),
        type: intent,
      },
    }).catch(() => null);
  } else {
    await prisma.visitorLead.create({
      data: {
        sessionId,
        type: intent,
        name,
        email,
        phone,
        city,
        details: mergedDetails,
        notes: notes || '',
      },
    }).catch(() => null);
  }

  return { name, email, phone, intent };
}

// ── Route ───────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (rateLimited(ip)) {
      return NextResponse.json(
        { success: false, error: 'Too many messages. Please wait a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const message = String(body?.message || '').trim().slice(0, MAX_MESSAGE_CHARS);
    const sessionIdIn = String(body?.sessionId || '').trim();
    const pageUrl = String(body?.pageUrl || '').slice(0, 300);

    if (!message) {
      return NextResponse.json({ success: false, error: 'message is required' }, { status: 400 });
    }

    // 1) Session — resume or create. EVERY message is recorded.
    let session = null;
    if (sessionIdIn) {
      session = await prisma.publicChatSession.findUnique({ where: { id: sessionIdIn } }).catch(() => null);
      if (session && session.messageCount >= MAX_TURNS) {
        return NextResponse.json(
          { success: false, error: 'This chat has reached its limit. Please start a new chat.' },
          { status: 400 }
        );
      }
    }
    if (!session) {
      session = await prisma.publicChatSession.create({
        data: { pageUrl, intent: 'UNKNOWN', status: 'ACTIVE' },
      });
    }
    const sessionId = session.id;

    await prisma.publicChatMessage.create({
      data: { sessionId, role: 'user', content: message },
    });

    // 2) History (including the message we just stored)
    const history = await prisma.publicChatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      take: HISTORY_WINDOW,
    });

    const knownBits: string[] = [];
    if (session.visitorName) knownBits.push(`name: ${session.visitorName}`);
    if (session.visitorEmail) knownBits.push(`email: ${session.visitorEmail}`);
    if (session.visitorPhone) knownBits.push(`phone: ${session.visitorPhone}`);
    if (session.intent !== 'UNKNOWN') knownBits.push(`intent: ${session.intent}`);
    const knownLine = knownBits.length
      ? `\nAlready captured from this visitor: ${knownBits.join(', ')}. Do NOT ask for these again.`
      : '\nNothing captured yet — politely work toward name, email and phone.';

    // 3) The reply
    let reply = '';
    try {
      reply = await llmChatComplete([
        { role: 'system', content: SYSTEM_PROMPT + knownLine },
        ...history.map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })),
      ]);
    } catch (e) {
      console.error('public-assistant: LLM failed:', e instanceof Error ? e.message : e);
      reply =
        'Sorry, I am having a small technical problem right now. Please try again in a moment — or leave your name and number here, and our team will call you back.';
    }

    await prisma.publicChatMessage.create({
      data: { sessionId, role: 'assistant', content: reply.slice(0, 6000) },
    });

    await prisma.publicChatSession.update({
      where: { id: sessionId },
      data: { messageCount: { increment: 2 }, updatedAt: new Date() },
    }).catch(() => null);

    // 4) Extract + fill the database (lead). A second small brain pass,
    //    deliberately separate so the visitor-facing reply stays natural.
    let captured: { name: string | null; email: string | null; phone: string | null; intent: string } = {
      name: session.visitorName,
      email: session.visitorEmail,
      phone: session.visitorPhone,
      intent: session.intent,
    };
    let capturedCity: string | null = null;
    let capturedNotes: string | null = null;
    let capturedDetails: unknown = null;
    try {
      const transcript = history
        .map((m) => `${m.role === 'user' ? 'VISITOR' : 'ASSISTANT'}: ${m.content}`)
        .join('\n')
        .slice(-6000);
      const raw = await llmChatComplete([
        { role: 'system', content: EXTRACTION_PROMPT },
        { role: 'user', content: transcript },
      ]);
      const extracted = parseJsonLoose(raw);
      if (extracted) {
        captured = await persistCaptured(sessionId, extracted);
        capturedCity = asString(extracted.city, 80);
        capturedNotes = asString(extracted.notes, 600);
        capturedDetails = extracted.details && typeof extracted.details === 'object' ? extracted.details : null;
      }
    } catch (e) {
      console.error('public-assistant: extraction failed:', e instanceof Error ? e.message : e);
    }

    // 5) Durable Supabase mirror so Company OS never loses chats/leads when Prisma DATABASE_URL is unset
    if (isSupabaseReady()) {
      const nowIso = new Date().toISOString();
      try {
        await supabase.from('activity_log').insert({
          owner_id: 'admin-1',
          action: 'PUBLIC_CHAT_TURN',
          entity_type: 'PUBLIC_CHAT',
          entity_id: sessionId,
          details: JSON.stringify({
            sessionId,
            pageUrl,
            userMessage: message.slice(0, 1200),
            assistantReply: reply.slice(0, 2000),
            captured: {
              ...captured,
              city: capturedCity,
              notes: capturedNotes,
              details: capturedDetails,
            },
            updatedAt: nowIso,
          }),
        });
      } catch (e) {
        console.warn('public-assistant: supabase ledger mirror failed (non-fatal)');
      }

      if (captured.email || captured.phone) {
        await upsertGuestLead({
          visitorId: `chat-${sessionId}`,
          fullName: captured.name || 'Website Visitor',
          email: captured.email,
          phone: captured.phone,
          areaOfInterest: capturedCity || 'Bengaluru',
          sourceAction: captured.intent === 'PG_OWNER' ? 'OWNER_CHAT' : 'CHAT_LEAD',
          notes: capturedNotes || `Intent: ${captured.intent} | ${message.slice(0, 200)}`,
        });
      }
    }

    return NextResponse.json({
      success: true,
      sessionId,
      reply,
      captured,
    });
  } catch (error) {
    console.error('POST /api/public-assistant/chat error:', error);
    return NextResponse.json(
      { success: false, error: 'The assistant is unavailable right now. Please try again.' },
      { status: 500 }
    );
  }
}
