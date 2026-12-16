/**
 * StayEg project report — admin-only serving.
 *
 * GET  ?format=html|pdf [&ticket=...] — the report itself. A plain <iframe>
 *      cannot attach an Authorization header, so admins first POST here to
 *      exchange their session for a short-lived HMAC-signed "view ticket"
 *      (5 minutes, bound to the admin's user id). The ticket only ever
 *      unlocks the report — nothing else.
 * POST — exchange a valid admin session/secret for a fresh ticket.
 *
 * Auth: x-admin-secret header OR Bearer JWT of an ADMIN user (POST),
 *       or a valid ticket (GET with ?ticket=).
 */

import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import { requireAdminAuth } from '@/lib/admin-access';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

const HTML_PATH = path.join(process.cwd(), 'docs', 'stayeg-figma-design-project.html');
const PDF_PATH = path.join(process.cwd(), 'docs', 'stayeg-figma-design-project.pdf');
const TICKET_TTL_MS = 5 * 60 * 1000; // 5 minutes

function secretKey(): string {
  return process.env.ADMIN_SECRET || process.env.JWT_SECRET || 'stayeg-report-fallback';
}

function signTicket(userId: string, expiry: number): string {
  return createHmac('sha256', secretKey()).update(`${userId}|${expiry}|project-report-view`).digest('hex');
}

function ticketValid(userId: string, expiry: string, sig: string): boolean {
  const exp = Number(expiry);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = signTicket(userId, exp);
  const a = Buffer.from(sig, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function userIsAdmin(userId: string): Promise<boolean> {
  try {
    const { data } = await supabaseAdmin
      .from('users')
      .select('id,role,is_approved')
      .eq('id', userId)
      .limit(1);
    const u = data?.[0];
    return !!u && u.role === 'ADMIN' && u.is_approved !== false;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }
  const userId = auth.userId || 'secret-session';
  const expiry = Date.now() + TICKET_TTL_MS;
  return NextResponse.json({
    success: true,
    ticket: `${userId}.${expiry}.${signTicket(userId, expiry)}`,
    expiresInMs: TICKET_TTL_MS,
  });
}

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const format = params.get('format') || 'html';
  const ticket = params.get('ticket') || '';

  // Path 1: header auth (dashboard fetches, direct API checks)
  const auth = await requireAdminAuth(request);
  let authorized = auth.ok;

  // Path 2: short-lived view ticket (the <iframe> inside the dashboard)
  if (!authorized && ticket) {
    const [userId, expiry, sig] = ticket.split('.');
    if (userId && expiry && sig && ticketValid(userId, expiry, sig)) {
      authorized = await userIsAdmin(userId);
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  try {
    if (format === 'pdf') {
      const buf = await readFile(PDF_PATH);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="stayeg-project-report.pdf"',
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const html = await readFile(HTML_PATH, 'utf-8');
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Report file unavailable: ${e instanceof Error ? e.message : 'unknown'}` },
      { status: 500 }
    );
  }
}
