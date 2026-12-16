/**
 * POST /api/ai/asr — speech-to-text for the assistant voice input.
 *
 * Body: { audioBase64: string }  (raw base64, no data: prefix required)
 * Response: { success: true, text: string } — empty text is still success.
 * Errors (bad audio, SDK failure) → JSON 502.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { agentModuleGate } from '@/lib/admin-access';

const MAX_BASE64_CHARS = 12_000_000;

export async function POST(request: NextRequest) {
  const auth = await requireSession(request);
  if ('error' in auth) return auth.error;

  // Main-admin access control: voice AI can be switched off.
  const gate = await agentModuleGate('voice');
  if (gate) {
    return NextResponse.json({ error: gate, gated: true }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64 : '';
  if (!audioBase64) {
    return NextResponse.json({ error: 'audioBase64 is required' }, { status: 400 });
  }
  if (audioBase64.length > MAX_BASE64_CHARS) {
    return NextResponse.json({ error: 'audioBase64 too large (max 12M chars)' }, { status: 400 });
  }

  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default;
    const zai = await ZAI.create();
    const response = await zai.audio.asr.create({ file_base64: audioBase64 });
    const text = (response as { text?: string } | null)?.text || '';
    return NextResponse.json({ success: true, text });
  } catch (error) {
    console.error('ASR error:', error);
    return NextResponse.json({ error: 'Speech recognition failed' }, { status: 502 });
  }
}
