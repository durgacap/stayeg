/**
 * AI Team ↔ Telegram bridge proxy (ADMIN console only).
 *
 * The bridge itself is a zero-dependency Bun mini-service on port 3030
 * (mini-services/telegram-agent-bridge). It long-polls the free Telegram
 * Bot API and routes owner/tenant/founder messages to the AI Team chat API.
 *
 * This Next route is the only path the browser may use to reach it:
 *   GET  /api/ai-team/telegram                    → bridge status
 *   POST /api/ai-team/telegram { action: 'set-token',  token }  → configure bot token
 *   POST /api/ai-team/telegram { action: 'send-test', chatId, text } → send a test message
 *
 * Auth: ADMIN JWT session. The bridge is protected by an internal key that
 * it generates into its config.json — only this server-side route can read it.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { readFile } from 'fs/promises';
import path from 'path';
import { agentModuleGate } from '@/lib/admin-access';

const BRIDGE = process.env.TELEGRAM_BRIDGE_BASE || 'http://127.0.0.1:3030';
const CONFIG_PATH = path.join(process.cwd(), 'mini-services', 'telegram-agent-bridge', 'config.json');

async function bridgeKey(): Promise<string> {
  try {
    const raw = await readFile(CONFIG_PATH, 'utf8');
    const cfg = JSON.parse(raw) as { internalKey?: string };
    return cfg.internalKey || '';
  } catch {
    return '';
  }
}

async function bridgeFetch(pathname: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null }> {
  const key = await bridgeKey();
  try {
    const res = await fetch(`${BRIDGE}${pathname}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(key ? { 'x-internal-key': key } : {}), ...(init?.headers || {}) },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;
  if (auth.user.role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden: admin only' }, { status: 403 });

  const key = await bridgeKey();
  if (!key) {
    return NextResponse.json({ success: true, bridgeRunning: false, configured: false, hint: 'Bridge service not initialised yet. Start mini-services/telegram-agent-bridge.' });
  }
  const res = await bridgeFetch('/status');
  if (!res.ok || !res.data) {
    return NextResponse.json({ success: true, bridgeRunning: false, configured: false, hint: 'Bridge is not responding on port 3030. Start it with: cd mini-services/telegram-agent-bridge && bun run dev' });
  }
  return NextResponse.json({ success: true, bridgeRunning: true, ...res.data });
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;
  if (auth.user.role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden: admin only' }, { status: 403 });

  // Main-admin access control: the Telegram bridge can be switched off.
  const gate = await agentModuleGate('telegram');
  if (gate) {
    return NextResponse.json({ error: gate, gated: true }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = String(body?.action || '');

  if (action === 'set-token') {
    const token = String(body?.token || '').trim();
    if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(token)) {
      return NextResponse.json({ error: 'That does not look like a Telegram bot token. Get one from @BotFather (format: 123456789:ABCdef...)' }, { status: 400 });
    }
    const res = await bridgeFetch('/config', { method: 'POST', body: JSON.stringify({ token }) });
    if (!res.ok || !res.data) {
      return NextResponse.json({ error: 'Bridge service is not reachable on port 3030. Start it first.' }, { status: 502 });
    }
    return NextResponse.json({ success: true, ...res.data });
  }

  if (action === 'send-test') {
    const chatId = String(body?.chatId || '').trim();
    const text = String(body?.text || '').trim() || 'StayEg AI Team bridge test — connection working.';
    if (!chatId) return NextResponse.json({ error: 'chatId is required (your numeric Telegram chat id)' }, { status: 400 });
    const res = await bridgeFetch('/send', { method: 'POST', body: JSON.stringify({ chatId, text }) });
    if (!res.ok || !res.data) return NextResponse.json({ error: 'Bridge is not reachable.' }, { status: 502 });
    return NextResponse.json({ success: true, ...res.data });
  }

  return NextResponse.json({ error: 'action must be set-token or send-test' }, { status: 400 });
}
