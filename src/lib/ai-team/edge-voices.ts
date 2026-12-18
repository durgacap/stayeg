/**
 * StayEg Indian voices — free Microsoft Edge neural TTS voice catalog.
 *
 * The founder's standing order: the team must not sound like a generic AI
 * voice-over. These are REAL South Indian neural voices at zero cost:
 *   - Nithya (the CEO character) speaks a Telugu female neural voice
 *     (te-IN-Shruti) — the closest honest match to a South Indian voice.
 *   - Every other teammate speaks Indian English / Hindi / Kannada neural
 *     voices so the whole team sounds like a Bangalore office.
 *
 * No API key, no payment — the free speech service Microsoft Edge's
 * "Read Aloud" feature uses.
 *
 * SYNTHESIS RUNS IN mini-services/voice-service (port 3031, plain node
 * runtime): the Edge TTS WebSocket handshake (SecMsGec v2 token) only
 * synthesizes reliably in a short-lived CJS `node -e` context — inside the
 * Next.js runtime, bun, and long-lived node processes it silently returns
 * empty audio. /api/ai/tts calls this service for the voices below.
 *
 * NOTE on voice cloning: a real person's voice (e.g. the actress the Nitya
 * character is modelled on) can never be cloned from movie audio without her
 * consent. These neural voices are the ethical free alternative the founder
 * accepted ("atleast take south indian voice").
 */

export interface EdgeVoiceDef {
  /** Edge neural voice short name. */
  shortName: string;
  label: string;
  gender: 'female' | 'male';
  /** What the UI calls this voice. */
  style: string;
}

/** Voice ids accepted by /api/ai/tts (the ones agents and UI reference). */
export const EDGE_VOICES: Record<string, EdgeVoiceDef> = {
  'nithya-telugu': { shortName: 'te-IN-ShrutiNeural', label: 'Nithya — Telugu female', gender: 'female', style: 'South Indian (Telugu)' },
  'indian-english': { shortName: 'en-IN-NeerjaNeural', label: 'Indian English female', gender: 'female', style: 'Indian English' },
  'indian-english-male': { shortName: 'en-IN-PrabhatNeural', label: 'Indian English male', gender: 'male', style: 'Indian English' },
  'hindi-female': { shortName: 'hi-IN-SwaraNeural', label: 'Hindi female', gender: 'female', style: 'Hindi' },
  'kannada-female': { shortName: 'kn-IN-SapnaNeural', label: 'Kannada female', gender: 'female', style: 'South Indian (Kannada)' },
  'telugu-male': { shortName: 'te-IN-MohanNeural', label: 'Telugu male', gender: 'male', style: 'South Indian (Telugu)' },
};

export function isEdgeVoice(voice: string): boolean {
  return voice in EDGE_VOICES;
}
