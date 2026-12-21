/**
 * POST /api/ai/tts — text-to-speech for the AI team / owner / tenant assistant.
 *
 * Body: { text: string, voice?: string, speed?: number }
 * Returns: audio (Content-Type audio/mpeg or audio/wav) — errors as JSON 502.
 *
 * Two free engines, zero cost:
 *   1. INDIAN NEURAL VOICES (default) — Microsoft Edge free speech service via
 *      src/lib/ai-team/edge-voices.ts. Nitya speaks a Telugu female voice
 *      (South Indian), the rest of the team speaks Indian English / Hindi /
 *      Kannada. This is what the founder asked for: a South Indian team voice,
 *      NOT a generic AI voice-over.
 *   2. BUILT-IN SDK VOICES (fallback) — z-ai TTS, used when an agent is still
 *      configured with a legacy voice id, or when Edge synthesis fails.
 *
 * A small module-level LRU cache (max 40 buffers) avoids re-synthesizing the
 * same phrases (greeting lines, confirmations) within one server lifetime.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { agentModuleGate } from '@/lib/admin-access';
import { EDGE_VOICES, isEdgeVoice } from '@/lib/ai-team/edge-voices';

/**
 * The Indian neural voices run in a dedicated mini-service
 * (mini-services/voice-service, port 3031, plain node runtime) because the
 * Edge TTS handshake only synthesizes reliably there. Server-to-server call
 * on the same machine — no gateway involvement needed.
 */
const VOICE_SERVICE_URL = process.env.VOICE_SERVICE_URL || 'http://127.0.0.1:3031';

const SDK_VOICES = ['tongtong', 'chuichui', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo'];
export const ALL_VOICE_IDS = [...Object.keys(EDGE_VOICES), ...SDK_VOICES];
const DEFAULT_VOICE = 'indian-english';
const MAX_TEXT = 1000;
const CACHE_MAX = 40;

const cache = new Map<string, { buf: Buffer; type: string }>();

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
  const requested = String(body?.voice || DEFAULT_VOICE);
  const voice = ALL_VOICE_IDS.includes(requested) ? requested : DEFAULT_VOICE;
  let speed = Number(body?.speed);
  if (!Number.isFinite(speed)) speed = 0.95;
  speed = Math.min(1.6, Math.max(0.6, speed));

  const key = `${voice}|${speed}|${capped}`;
  const hit = cache.get(key);
  if (hit) {
    // Refresh recency (Map iteration is insertion-ordered)
    cache.delete(key);
    cache.set(key, hit);
    return new NextResponse(new Uint8Array(hit.buf), {
      headers: { 'Content-Type': hit.type, 'Cache-Control': 'no-store', 'X-Voice-Engine': hit.type === 'audio/mpeg' ? 'edge-indian' : 'sdk' },
    });
  }

  try {
    let buf: Buffer;
    let type: string;

    if (isEdgeVoice(voice)) {
      // Speed is applied at playback time (client playbackRate) — the free
      // Edge neural voices ignore prosody server-side. 27s budget matches the
      // voice-service's own fail-fast budget (9s x3 + gaps) so a stalled Edge
      // connection falls back in seconds, never after a 30s silence.
      const svcRes = await fetch(`${VOICE_SERVICE_URL}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: capped, voice }),
        signal: AbortSignal.timeout(27000),
      });
      if (!svcRes.ok) throw new Error(`voice service ${svcRes.status}`);
      buf = Buffer.from(await svcRes.arrayBuffer());
      if (buf.length < 800) throw new Error('voice service empty audio');
      type = 'audio/mpeg';
    } else {
      const ZAI = (await import('z-ai-web-dev-sdk')).default;
      const zai = await ZAI.create();
      const response = await zai.audio.tts.create({
        input: capped,
        voice,
        speed,
        response_format: 'wav',
        stream: false,
      });
      buf = Buffer.from(await response.arrayBuffer());
      type = 'audio/wav';
    }

    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { buf, type });

    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Voice-Engine': isEdgeVoice(voice) ? 'edge-indian' : 'sdk' },
    });
  } catch (error) {
    console.error('TTS error:', error);
    // Edge voice failed (network) — retry once with the built-in SDK voice so
    // the agent still speaks instead of staying silent. The X-Voice-Engine
    // header lets the client know this is the generic fallback.
    if (isEdgeVoice(voice)) {
      try {
        const ZAI = (await import('z-ai-web-dev-sdk')).default;
        const zai = await ZAI.create();
        const response = await zai.audio.tts.create({
          input: capped,
          voice: 'tongtong',
          speed,
          response_format: 'wav',
          stream: false,
        });
        const buf = Buffer.from(await response.arrayBuffer());
        return new NextResponse(new Uint8Array(buf), {
          headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'X-Voice-Engine': 'sdk-fallback' },
        });
      } catch { /* fallthrough */ }
    }
    return NextResponse.json({ error: 'Text-to-speech failed' }, { status: 502 });
  }
}
