/**
 * POST /api/ai/tts — text-to-speech for the owner/tenant assistant.
 *
 * Body: { text: string, voice?: string, speed?: number }
 * Returns: audio/wav (Content-Type) — errors as JSON 502.
 *
 * A small module-level LRU cache (max 40 buffers) avoids re-synthesizing the
 * same phrases (greeting lines, confirmations) within one server lifetime.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { agentModuleGate } from '@/lib/admin-access';

const VOICES = ['tongtong', 'chuichui', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo'];
const MAX_TEXT = 1000;
const CACHE_MAX = 40;

const cache = new Map<string, Buffer>();

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;

  // Main-admin access control: voice AI can be switched off.
  const gate = await agentModuleGate('voice');
  if (gate) {
    return NextResponse.json({ error: gate, gated: true }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'text is required' }, { status: 400 });
  }
  const capped = text.slice(0, MAX_TEXT);
  const voice = VOICES.includes(String(body?.voice)) ? String(body.voice) : 'tongtong';
  let speed = Number(body?.speed);
  if (!Number.isFinite(speed)) speed = 1.0;
  speed = Math.min(2.0, Math.max(0.5, speed));

  const key = `${voice}|${speed}|${capped}`;
  const hit = cache.get(key);
  if (hit) {
    // Refresh recency (Map iteration is insertion-ordered)
    cache.delete(key);
    cache.set(key, hit);
    return new NextResponse(new Uint8Array(hit), {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' },
    });
  }

  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default;
    const zai = await ZAI.create();
    const response = await zai.audio.tts.create({
      input: capped,
      voice,
      speed,
      response_format: 'wav',
      stream: false,
    });
    const buf = Buffer.from(await response.arrayBuffer());

    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, buf);

    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('TTS error:', error);
    return NextResponse.json({ error: 'Text-to-speech failed' }, { status: 502 });
  }
}
