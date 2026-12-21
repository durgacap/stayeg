'use client';

/**
 * StayEg voice client (browser side, zero cost).
 *
 * Powers Talking Mode — a real voice conversation with an AI teammate:
 *   speak -> /api/ai/asr (server speech-to-text) -> agent brain -> voice out.
 *
 * Two free voice engines for replies, chosen in the UI:
 *   1. 'server' — the built-in TTS endpoint (/api/ai/tts), the StayEg voice.
 *   2. 'device' — the phone/laptop's own speechSynthesis engine, which on
 *      Indian devices picks a female Indian-English / Telugu / Hindi voice
 *      that many people find more natural than a generic AI voice.
 *
 * NOTE ON VOICE CLONING: the character voice is an AI approximation. The real
 * actress's voice is never cloned — a real person's voice is personal and
 * cloning it without consent is not allowed. That is why the engine picker
 * exists: it lets people choose the sound they like best, honestly.
 */

import { authFetch } from '@/lib/api-client';

export type VoiceEngine = 'server' | 'device';

// ────────────────────────────────────────────────────────────
// Recorder helpers
// ────────────────────────────────────────────────────────────

/** Best recording mimetype the current browser supports (webm/opus preferred). */
export function pickRecorderMime(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

/** Blob -> raw base64 (no data: prefix), ready for /api/ai/asr. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = String(reader.result || '');
      resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s);
    };
    reader.onerror = () => reject(new Error('could not read the recording'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Play an audio blob and resolve when it finishes (rejects on failure).
 * rate: playback speed (0.8–1.3) — applied via playbackRate so the server
 * audio can stay natural while the founder can still pick a calmer pace.
 * Includes a playback watchdog: on some devices (headless browsers, blocked
 * audio output, suspended autoplay) the 'ended' event never fires — without
 * this watchdog Talking Mode would hang on "she is speaking" forever.
 *   - never starts within 4s          -> reject (caller falls back to device voice)
 *   - time stops advancing for 3s     -> resolve (treat as finished, move on)
 *   - absolute cap 90s                -> resolve
 */
export function playAudioBlob(blob: Blob, register?: (a: HTMLAudioElement | null) => void, rate?: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    if (rate && Number.isFinite(rate)) {
      audio.playbackRate = Math.min(1.3, Math.max(0.8, rate));
    }
    let done = false;
    let lastTime = -1;
    let stallPolls = 0;
    let noStartPolls = 0;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      if (register) register(null);
      try { audio.pause(); } catch { /* ignore */ }
      URL.revokeObjectURL(url);
      window.clearInterval(poll);
      window.clearTimeout(cap);
      if (ok) resolve();
      else reject(new Error('audio playback failed'));
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    if (register) register(audio);
    audio.play().catch(() => finish(false));

    const poll = window.setInterval(() => {
      if (done) return;
      const t = audio.currentTime;
      if (audio.paused && t === 0) {
        noStartPolls += 1;
        if (noStartPolls >= 4) finish(false); // never started — try the next engine
        return;
      }
      if (t > 0 && t === lastTime) {
        stallPolls += 1;
        if (stallPolls >= 3) finish(true); // stalled mid-playback — continue the call
        return;
      }
      stallPolls = 0;
      noStartPolls = 0;
      lastTime = t;
    }, 1000);
    const cap = window.setTimeout(() => finish(true), 90000);
  });
}

// ────────────────────────────────────────────────────────────
// Device voice (speechSynthesis) — prefers Indian female voices
// ────────────────────────────────────────────────────────────

const FEMALE_HINT = /(female|woman|neerja|swara|heera|pragati|vidya|asha|lekha|samantha|zira|aria|jenny|google)/i;
const LANG_PREFS = ['te-IN', 'hi-IN', 'en-IN', 'en-GB', 'en-US'];

/**
 * Speak text with the device's own voice. Resolves true when the speech
 * FINISHES (so callers can chain "listen again after she finishes"), false
 * when the device cannot speak or stalls.
 */
export function browserSpeak(text: string, register?: (u: SpeechSynthesisUtterance | null) => void): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return resolve(false);
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const clean = text.replace(/[*_#`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 700);
      if (!clean) return resolve(false);
      const utter = new SpeechSynthesisUtterance(clean);
      // Calm, human pacing — the founder asked for natural, NOT expressive.
      utter.rate = 0.95;
      utter.pitch = 1.0;
      const pick = () => {
        const voices = synth.getVoices() || [];
        for (const lang of LANG_PREFS) {
          const m = voices.find((v) => v.lang === lang && FEMALE_HINT.test(v.name)) || voices.find((v) => v.lang === lang);
          if (m) return m;
        }
        return voices.find((v) => FEMALE_HINT.test(v.name)) || null;
      };
      const chosen = pick();
      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang;
      } else {
        utter.lang = 'en-IN';
      }
      let done = false;
      const finish = (ok: boolean) => {
        if (!done) {
          done = true;
          if (register) register(null);
          resolve(ok);
        }
      };
      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);
      if (register) register(utter);
      synth.speak(utter);
      // If the engine silently stalls (voices still loading), unblock the flow.
      window.setTimeout(() => {
        if (!done && !synth.speaking && !synth.pending) finish(false);
      }, 3000);
      // Absolute watchdog: never hang the call. Estimated speech time plus a
      // safety margin — engines that never fire onend get unblocked.
      window.setTimeout(() => finish(true), Math.max(20000, clean.length * 90 + 10000));
    } catch {
      resolve(false);
    }
  });
}

// ────────────────────────────────────────────────────────────
// Server voice (/api/ai/tts) — the StayEg AI voice
// ────────────────────────────────────────────────────────────

function chunkText(text: string, max = 900): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?\u0964]+[.!?\u0964]*/g) || [text];
  const chunks: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length <= max) {
      cur += s;
      continue;
    }
    if (cur.trim()) chunks.push(cur.trim());
    if (s.length <= max) {
      cur = s;
    } else {
      for (let i = 0; i < s.length; i += max) chunks.push(s.slice(i, i + max));
      cur = '';
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

async function serverTtsChunk(text: string, voice: string, speed: number): Promise<Blob | null> {
  const clean = text.replace(/[*_#`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!clean) return null;
  try {
    const res = await authFetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, voice, speed }),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 800 ? blob : null;
  } catch {
    return null;
  }
}

/**
 * Speak a full reply, honouring the chosen engine, with automatic fallback:
 *   server voice fails on some chunk -> the rest switches to the device voice
 *   (a half-spoken reply is worse than a differently-voiced one).
 * Natural rhythm: a short pause between sentence chunks so she breathes like a
 * person instead of machine-gunning sentences (the founder's feedback).
 * Returns the engine that actually produced the audio, or 'failed'.
 */
export async function speakText(
  text: string,
  engine: VoiceEngine,
  voice: string,
  speed: number,
  registerAudio?: (a: HTMLAudioElement | null) => void,
): Promise<VoiceEngine | 'failed'> {
  const clean = text.replace(/[*_#`]/g, '').trim();
  if (!clean) return 'failed';

  if (engine === 'server') {
    let spokeAny = false;
    const chunks = chunkText(clean);
    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci];
      const blob = await serverTtsChunk(chunk, voice, speed);
      if (!blob) {
        // This chunk failed on the server (Edge stall). NEVER drop the rest of
        // the reply silently — the founder heard "incomplete" answers because
        // of exactly this. Speak everything remaining with the device voice.
        const rest = chunks.slice(ci).join(' ');
        if (rest.trim()) {
          const okRest = await browserSpeak(rest);
          return okRest ? 'device' : (spokeAny ? 'server' : 'failed');
        }
        break;
      }
      try {
        await playAudioBlob(blob, registerAudio, speed);
        spokeAny = true;
        // Small human pause between sentences (not after the last one).
        if (ci < chunks.length - 1) await new Promise((r) => setTimeout(r, 220));
      } catch {
        const rest = chunks.slice(ci).join(' ');
        if (rest.trim()) {
          const okRest = await browserSpeak(rest);
          return okRest ? 'device' : (spokeAny ? 'server' : 'failed');
        }
        break;
      }
    }
    if (spokeAny) return 'server';
  }

  const ok = await browserSpeak(clean);
  return ok ? 'device' : 'failed';
}

/** Cancel any device speech currently playing (barge-in). */
export function cancelBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}
