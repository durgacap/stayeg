/**
 * StayEg Voice Service — free South Indian neural TTS (msedge-tts).
 *
 * WHY A SEPARATE SERVICE + SPAWNED WORKERS:
 * The free Microsoft Edge neural voices depend on a runtime-sensitive
 * WebSocket handshake (SecMsGec v2 token). Empirically in this machine the
 * synthesis ONLY succeeds when the package runs in a short-lived
 * `node -e` (CJS eval) context — inside Next.js, inside bun, and even as a
 * long-lived node file process the service returns empty audio. So this
 * service keeps ONE stable HTTP endpoint and spawns a tiny node worker per
 * synthesis (about 2-3s each; the /api/ai/tts cache absorbs repeats).
 *
 * Started with: bun run dev  →  node --watch index.ts
 *
 * Endpoints:
 *   GET  /health                 → { ok: true, voices: [...] }
 *   POST /tts                    → body { text, voice } = audio/mpeg
 *
 * Voices (all free, no API key):
 *   nithya-telugu       te-IN-ShrutiNeural   (Telugu female — South Indian)
 *   indian-english      en-IN-NeerjaNeural   (Indian English female)
 *   indian-english-male en-IN-PrabhatNeural  (Indian English male)
 *   hindi-female        hi-IN-SwaraNeural    (Hindi female)
 *   kannada-female      kn-IN-SapnaNeural    (Kannada female — South Indian)
 *   telugu-male         te-IN-MohanNeural    (Telugu male — South Indian)
 */

import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 3031;

const VOICES: Record<string, string> = {
  'nithya-telugu': 'te-IN-ShrutiNeural',
  'indian-english': 'en-IN-NeerjaNeural',
  'indian-english-male': 'en-IN-PrabhatNeural',
  'hindi-female': 'hi-IN-SwaraNeural',
  'kannada-female': 'kn-IN-SapnaNeural',
  'telugu-male': 'te-IN-MohanNeural',
};

// Path to this service's own node_modules (the worker resolves from here).
const SERVICE_DIR = join(dirname(fileURLToPath(import.meta.url)));

// ── Connection-rate protection ──
// Microsoft silently drops synthesis when this IP opens too many websocket
// connections in a short window. Real conversation pace (one reply every few
// seconds, max ~8 connections back to back) is INSIDE the budget — but bursts
// are not. So: one connection at a time, minimum spacing between them, plus a
// small phrase cache. Failures still fall through to the SDK voice upstream,
// so Nitya ALWAYS speaks — worst case with the fallback voice.
let queueTail: Promise<unknown> = Promise.resolve();
const MIN_SPACING_MS = 1200;
let lastStart = 0;
const phraseCache = new Map<string, Buffer>();
const PHRASE_CACHE_MAX = 60;

/** The worker script — runs as `node -e` (the only context that works).
 *  IMPORTANT: keep this EXACT structure (.then chain, no wrapper promise, no
 *  watchdog timer) — it is the empirically proven-working pattern. Wrapped
 *  async/await variants of the same code silently get their audio stream cut. */
const WORKER_SCRIPT = `
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const tts = new MsEdgeTTS();
tts.setMetadata(process.argv[2], OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3).then(() => {
  const { audioStream } = tts.toStream(process.argv[1]);
  const chunks = [];
  audioStream.on('data', (c) => chunks.push(c));
  audioStream.on('end', () => {
    const buf = Buffer.concat(chunks);
    if (buf.length > 300) { process.stdout.write(buf.toString('base64')); process.exit(0); }
    else { console.error('WORKER_FAIL: empty ' + buf.length); process.exit(1); }
  });
  audioStream.on('error', (e) => { console.error('WORKER_FAIL: ' + e.message); process.exit(1); });
}).catch(e => { console.error('WORKER_FAIL: ' + e.message); process.exit(1); });
`;

async function synthesize(text: string, edgeVoiceName: string): Promise<Buffer> {
  const cacheKey = `${edgeVoiceName}|${text}`;
  const hit = phraseCache.get(cacheKey);
  if (hit) {
    // Refresh recency.
    phraseCache.delete(cacheKey);
    phraseCache.set(cacheKey, hit);
    return hit;
  }

  // Serialize: every synthesis waits its turn, spaced from the previous one.
  const run = queueTail.then(async () => {
    const wait = Math.max(0, MIN_SPACING_MS - (Date.now() - lastStart));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastStart = Date.now();
    try {
      return await spawnWorker(text, edgeVoiceName);
    } catch (e) {
      // One gentler retry — often the very next connection is accepted.
      await new Promise((r) => setTimeout(r, 5000));
      lastStart = Date.now();
      return await spawnWorker(text, edgeVoiceName);
    }
  });
  queueTail = run.then(() => undefined, () => undefined);
  const buf = (await run) as Buffer;

  if (phraseCache.size >= PHRASE_CACHE_MAX) {
    const oldest = phraseCache.keys().next().value;
    if (oldest !== undefined) phraseCache.delete(oldest);
  }
  phraseCache.set(cacheKey, buf);
  return buf;
}

function spawnWorker(text: string, edgeVoiceName: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      'node',
      ['-e', WORKER_SCRIPT, text, edgeVoiceName],
      { cwd: SERVICE_DIR, timeout: 28000, maxBuffer: 20 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err || !stdout) {
          const reason = String(stderr || '').split('\n').find((l) => l.startsWith('WORKER_FAIL')) || (err ? err.message : 'no audio');
          const rawdump = String(stderr || '').split('\n').find((l) => l.startsWith('RAWDUMP='));
          if (rawdump) console.error(rawdump.slice(0, 500));
          reject(new Error(reason));
          return;
        }
        resolve(Buffer.from(stdout, 'base64'));
      },
    );
  });
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'stayeg-voice', voices: Object.keys(VOICES) }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/tts') {
    let raw = '';
    req.on('data', (c: Buffer) => { raw += c; if (raw.length > 1_000_000) req.destroy(); });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}') as { text?: string; voice?: string };
        const text = String(body?.text || '').replace(/[*_#`>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
        const voice = body?.voice && VOICES[body.voice] ? body.voice : 'indian-english';
        if (!text) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'text is required' }));
          return;
        }
        const buf = await synthesize(text, VOICES[voice]);
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' });
        res.end(buf);
      } catch (e) {
        console.error('voice-service /tts error:', e instanceof Error ? e.message : e);
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'tts failed' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`StayEg voice service listening on :${PORT} — voices: ${Object.keys(VOICES).join(', ')}`);
});
