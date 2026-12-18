'use client';

/**
 * Talking Mode — a REAL voice conversation with an AI teammate.
 *
 * How it works (all free, zero-cost APIs):
 *   1. Tap the mic -> the browser records you (MediaRecorder).
 *   2. Tap again to send -> server speech-to-text (/api/ai/asr) writes what
 *      you said.
 *   3. The agent thinks with her real tools (/api/ai-team/chat) and answers
 *      in plain human language.
 *   4. Her reply is spoken aloud (StayEg server voice, or the device's own
 *      Indian female voice) and, in hands-free mode, the mic opens again
 *      automatically — like a phone call.
 *
 * HONEST VOICE NOTE (shown in the UI too): this is an AI voice inspired by
 * the character. A real person's voice (e.g. the actress the character is
 * modelled on) cannot and should not be cloned without her consent — so the
 * founder can choose between the StayEg AI voice and the device's natural
 * Indian female voice instead.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic, PhoneOff, Loader2, Headphones, HeadphoneOff, Volume2, Smartphone,
  Keyboard, Info, Square, Sparkles, AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authFetch } from '@/lib/api-client';
import type { AgentDef } from '@/lib/ai-team/agents';
import {
  blobToBase64, pickRecorderMime, speakText, cancelBrowserSpeech,
  type VoiceEngine,
} from '@/lib/voice-client';

type Phase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

interface TalkMsg {
  role: 'user' | 'assistant';
  content: string;
}

interface VoiceTalkModeProps {
  open: boolean;
  agent: AgentDef;
  language: string;
  /** Existing chat session so the agent remembers the conversation. */
  history: TalkMsg[];
  /** Commit a completed voice exchange into the hub chat session. */
  onExchange: (user: string, reply: string) => void;
  onClose: () => void;
}

const MAX_RECORD_MS = 20000;
const VOICE_NOTE =
  'This is an AI voice inspired by the character. A real person\u2019s voice can never be cloned without their consent — so pick the engine you like: the StayEg AI voice or your device\u2019s natural Indian female voice.';

/** Saved talking-mode preferences (hands-free, voice engine, speed). */
function readPrefs(): { handsFree: boolean; engine: VoiceEngine; speed: number } {
  if (typeof window === 'undefined') return { handsFree: true, engine: 'server', speed: 1.0 };
  try {
    const hf = window.sessionStorage.getItem('stayeg-talk-handsfree');
    const eng = window.sessionStorage.getItem('stayeg-talk-engine');
    const sp = window.sessionStorage.getItem('stayeg-talk-speed');
    const parsedSpeed = sp ? Number(JSON.parse(sp)) || 1.0 : 1.0;
    return {
      handsFree: hf ? JSON.parse(hf) !== false : true,
      engine: eng && JSON.parse(eng) === 'device' ? 'device' : 'server',
      speed: Math.min(1.5, Math.max(0.8, parsedSpeed)),
    };
  } catch {
    return { handsFree: true, engine: 'server', speed: 1.0 };
  }
}

export default function VoiceTalkMode({ open, agent, language, history, onExchange, onClose }: VoiceTalkModeProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [log, setLog] = useState<TalkMsg[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([0.08, 0.08, 0.08, 0.08, 0.08]);
  const [handsFree, setHandsFree] = useState<boolean>(() => readPrefs().handsFree);
  const [engine, setEngine] = useState<VoiceEngine>(() => readPrefs().engine);
  const [speed, setSpeed] = useState(() => readPrefs().speed);
  const [textFallback, setTextFallback] = useState(false);
  const [textInput, setTextInput] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef<string>('');
  const genRef = useRef(0); // generation token — stale async turns are ignored
  const phaseRef = useRef<Phase>('idle');
  const handsFreeRef = useRef(handsFree);
  const engineRef = useRef(engine);
  const speedRef = useRef(speed);
  const localRef = useRef<TalkMsg[]>([]);
  const historyRef = useRef(history);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const startListeningRef = useRef<() => void>(() => undefined);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const meterRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  // Mirror state into refs outside of render (React compiler rule: no ref
  // writes during render). These refs let async callbacks read the freshest
  // values without re-creating every function.
  useEffect(() => {
    phaseRef.current = phase;
    handsFreeRef.current = handsFree;
    engineRef.current = engine;
    speedRef.current = speed;
    historyRef.current = history;
  }, [phase, handsFree, engine, speed, history]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem('stayeg-talk-handsfree', JSON.stringify(handsFree));
      window.sessionStorage.setItem('stayeg-talk-engine', JSON.stringify(engine));
      window.sessionStorage.setItem('stayeg-talk-speed', JSON.stringify(speed));
    } catch { /* ignore */ }
  }, [handsFree, engine, speed]);

  useEffect(() => {
    if (logEndRef.current) logEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [log, error]);

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRef.current) {
      window.clearInterval(meterRef.current);
      meterRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    if (audioElRef.current) {
      try { audioElRef.current.pause(); } catch { /* ignore */ }
      audioElRef.current = null;
    }
    cancelBrowserSpeech();
    utterRef.current = null;
  }, []);

  const releaseStream = useCallback(() => {
    if (audioCtxRef.current) {
      try { void audioCtxRef.current.close(); } catch { /* ignore */ }
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // ── The conversation engine: speak -> think -> speak back ──
  const converse = useCallback(async (said: string) => {
    const gen = ++genRef.current;
    // Build the new log SYNCHRONOUSLY via the ref — a setState updater may run
    // lazily (after render), and the API call below needs the user message NOW.
    const withUser: TalkMsg[] = [...localRef.current, { role: 'user' as const, content: said }];
    localRef.current = withUser;
    setLog(withUser);
    setPhase('thinking');
    setError(null);

    // Ask the agent — same brain as the console chat, real tools included.
    // The talk session is self-contained: seeded from the console history when
    // the overlay opened, then grown here. (Re-reading the hub history each
    // turn would DUPLICATE committed exchanges — it already contains them.)
    const convo = withUser.slice(-16);
    let reply = '';
    try {
      const res = await authFetch('/api/ai-team/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: agent.id,
          messages: convo.map((m) => ({ role: m.role, content: m.content })),
          language,
          channel: 'web',
        }),
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean; reply?: string } | null;
      if (data && typeof data.reply === 'string' && data.reply.trim()) reply = data.reply.trim();
    } catch { /* handled below */ }

    if (gen !== genRef.current) return; // founder interrupted / closed

    if (!reply) {
      setError(`${agent.name.split(' ')[0]} could not reply right now — check the connection and try again.`);
      setPhase('idle');
      return;
    }

    const withReply: TalkMsg[] = [...localRef.current, { role: 'assistant' as const, content: reply }];
    localRef.current = withReply;
    setLog(withReply);
    onExchange(said, reply);

    // Speak the reply out loud.
    setPhase('speaking');
    const used = await speakText(reply, engineRef.current, agent.voice || 'tongtong', speedRef.current, (a) => { audioElRef.current = a; });
    if (gen !== genRef.current) return;
    if (used === 'failed') {
      setError('Could not play audio on this device — read the reply above.');
    }
    setPhase('idle');
    // Hands-free: like a phone call, listen again once she finishes.
    // startListening is reached through a ref — converse is defined before it,
    // and the ref always points to the latest recorder opener.
    if (handsFreeRef.current) {
      window.setTimeout(() => {
        if (genRef.current === gen && phaseRef.current === 'idle') startListeningRef.current();
      }, 700);
    }
  }, [agent.id, agent.name, agent.voice, language, onExchange]);

  // ── Recording ──
  const processRecording = useCallback(async () => {
    const gen = ++genRef.current;
    clearTimers();
    const blob = new Blob(chunksRef.current, { type: mimeRef.current || 'audio/webm' });
    chunksRef.current = [];
    if (blob.size < 1200) {
      setError('I did not hear anything — tap the mic and speak a little louder.');
      setPhase('idle');
      return;
    }
    setPhase('transcribing');
    let said = '';
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await authFetch('/api/ai/asr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64 }),
      });
      const data = (await res.json().catch(() => null)) as { text?: string } | null;
      if (res.ok && data?.text) said = String(data.text).trim();
    } catch { /* handled below */ }
    if (gen !== genRef.current) return;
    if (!said) {
      setError('I could not catch that — try again, a bit closer to the mic.');
      setPhase('idle');
      return;
    }
    await converse(said);
  }, [clearTimers, converse]);

  const stopListening = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop(); // onstop -> processRecording
    }
    clearTimers();
  }, [clearTimers]);

  const startListening = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    setError(null);
    setElapsed(0);
    stopAudio();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setTextFallback(true);
      setError('Microphone access is needed for talking mode. You can also type below.');
      setPhase('idle');
      return;
    }
    if (phaseRef.current !== 'idle') {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    streamRef.current = stream;
    const mime = pickRecorderMime();
    mimeRef.current = mime;
    try {
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        if (recorderRef.current === rec) recorderRef.current = null;
        void processRecording();
      };
      recorderRef.current = rec;
      rec.start();
      setPhase('listening');
      startedAtRef.current = Date.now();

      // Live mic level meter (the five bars) — real sound pressure, no fake.
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        src.connect(an);
        audioCtxRef.current = ctx;
        analyserRef.current = an;
      } catch {
        analyserRef.current = null;
      }
      meterRef.current = window.setInterval(() => {
        const an = analyserRef.current;
        if (!an) return;
        const data = new Uint8Array(an.frequencyBinCount);
        an.getByteFrequencyData(data);
        const bands = [0, 1, 2, 3, 4].map((b) => {
          const start = Math.floor((b * data.length) / 8);
          const end = Math.floor(((b + 2) * data.length) / 8);
          let sum = 0;
          for (let i = start; i < end; i++) sum += data[i];
          return Math.min(1, sum / Math.max(1, end - start) / 150);
        });
        setLevels(bands);
      }, 110);
      timerRef.current = window.setInterval(() => {
        const ms = Date.now() - startedAtRef.current;
        setElapsed(Math.floor(ms / 1000));
        if (ms >= MAX_RECORD_MS) stopListening();
      }, 250);
    } catch {
      releaseStream();
      setError('Recording is not supported on this browser — type your message below instead.');
      setTextFallback(true);
      setPhase('idle');
    }
  }, [processRecording, releaseStream, stopAudio, stopListening]);

  // Keep the ref in sync so hands-free resume always opens the latest recorder.
  useEffect(() => {
    startListeningRef.current = () => {
      void startListening();
    };
  }, [startListening]);

  // When the call opens, seed the conversation with the console chat history
  // so the agent remembers everything said in the console. Ref write in an
  // effect (never during render); the log display starts clean.
  useEffect(() => {
    if (open) {
      localRef.current = historyRef.current.map((m) => ({ role: m.role, content: m.content }));
    }
  }, [open]);

  const micClick = useCallback(() => {
    if (phaseRef.current === 'listening') {
      stopListening(); // tap to send, exactly like a voice note
    } else if (phaseRef.current === 'speaking') {
      // Barge-in: cut her off mid-sentence and listen — like a real call.
      genRef.current += 1;
      stopAudio();
      setPhase('idle');
      void startListening();
    } else if (phaseRef.current === 'idle') {
      void startListening();
    }
  }, [startListening, stopAudio]);

  const sendText = useCallback(() => {
    const said = textInput.trim();
    if (!said || phaseRef.current !== 'idle') return;
    setTextInput('');
    void converse(said);
  }, [textInput, converse]);

  // ── Lifecycle hygiene ──
  // Reset happens in the close HANDLER (not an effect) so no setState fires
  // synchronously inside effects; the parent only ever closes via onClose.
  const handleClose = useCallback(() => {
    genRef.current += 1;
    clearTimers();
    stopAudio();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      try { rec.stop(); } catch { /* ignore */ }
      recorderRef.current = null;
    }
    releaseStream();
    setPhase('idle');
    setError(null);
    setLog([]);
    localRef.current = [];
    setTextFallback(false);
    onClose();
  }, [clearTimers, stopAudio, releaseStream, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  useEffect(() => () => {
    // unmount safety
    genRef.current += 1;
    clearTimers();
    stopAudio();
    releaseStream();
     
  }, []);

  const statusText: Record<Phase, string> = {
    idle: handsFree && log.length > 0 ? 'Tap the mic to reply — or just wait, hands-free is on' : `Tap the mic and speak to ${agent.name.split(' ')[0]}`,
    listening: 'Listening… tap again to send',
    transcribing: 'Writing down what you said…',
    thinking: `${agent.name.split(' ')[0]} is thinking…`,
    speaking: `${agent.name.split(' ')[0]} is speaking — tap the mic to interrupt`,
  };

  const busy = phase === 'transcribing' || phase === 'thinking';

  const micVisual = () => {
    if (phase === 'listening') {
      return (
        <Button
          onClick={micClick}
          className="size-20 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-2xl ring-8 ring-red-500/30"
          aria-label="Stop and send your voice message"
        >
          <Square className="size-7 fill-current" />
        </Button>
      );
    }
    if (busy) {
      return (
        <Button disabled className="size-20 rounded-full bg-white/20 text-white shadow-2xl" aria-label="Processing">
          <Loader2 className="size-7 animate-spin" />
        </Button>
      );
    }
    return (
      <Button
        onClick={micClick}
        className="size-20 rounded-full bg-white hover:bg-white/90 text-gray-900 shadow-2xl ring-8 ring-white/20"
        aria-label={phase === 'speaking' ? 'Interrupt and speak' : 'Start talking'}
      >
        <Mic className="size-7" />
      </Button>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[100] bg-gradient-to-br text-white overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Talking mode with ${agent.name}`}
        >
          {/* Character-tinted backdrop + dark scrim so text stays readable */}
          <div className={`absolute inset-0 bg-gradient-to-br ${agent.color} opacity-90`} aria-hidden />
          <div className="absolute inset-0 bg-black/40 backdrop-blur-xl" aria-hidden />

          <div className="relative h-full flex flex-col items-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] overflow-y-auto">
            {/* Top bar */}
            <div className="w-full max-w-2xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`size-11 rounded-2xl bg-gradient-to-br ${agent.color} flex items-center justify-center shadow-lg shrink-0`} aria-hidden>
                  <Sparkles className="size-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold leading-tight flex items-center gap-2">
                    {agent.name}
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide bg-white/15 rounded-full px-2 py-0.5">
                      <span className={`size-1.5 rounded-full ${phase === 'listening' ? 'bg-red-400 animate-pulse' : 'bg-green-400'}`} />
                      Talking Mode
                    </span>
                  </p>
                  <p className="text-xs text-white/70 truncate">{agent.role}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClose}
                className="text-white hover:bg-white/15 rounded-full h-10 shrink-0"
                aria-label="End talking mode"
              >
                <PhoneOff className="size-5" />
                <span className="hidden sm:inline ml-1.5 text-sm">End</span>
              </Button>
            </div>

            {/* Centre: avatar + pulse rings + equalizer */}
            <div className="flex-1 flex flex-col items-center justify-center gap-4 sm:gap-6 min-h-0 py-2">
              <div className="relative flex items-center justify-center">
                {(phase === 'speaking' || phase === 'listening') && (
                  <>
                    <motion.span
                      className={`absolute size-44 rounded-full ${phase === 'listening' ? 'bg-red-500/25' : 'bg-white/20'}`}
                      animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                      aria-hidden
                    />
                    <motion.span
                      className={`absolute size-44 rounded-full ${phase === 'listening' ? 'bg-red-500/20' : 'bg-white/15'}`}
                      animate={{ scale: [1, 1.6], opacity: [0.5, 0] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut', delay: 0.5 }}
                      aria-hidden
                    />
                  </>
                )}
                <motion.div
                  animate={phase === 'speaking' ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                  transition={{ duration: 0.9, repeat: phase === 'speaking' ? Infinity : 0 }}
                  className={`size-28 sm:size-36 lg:size-40 rounded-full bg-gradient-to-br ${agent.color} flex items-center justify-center shadow-2xl ring-4 ring-white/25 shrink-0`}
                >
                  <Sparkles className="size-10 sm:size-12 lg:size-14 text-white/95" aria-hidden />
                </motion.div>
              </div>

              {/* Equalizer — real mic levels while listening, playback rhythm while speaking */}
              <div className="flex items-end gap-1.5 h-12" aria-hidden>
                {(phase === 'listening' ? levels : [0.5, 0.8, 0.45, 0.85, 0.35]).map((v, i) => (
                  <motion.span
                    key={i}
                    className="w-1.5 rounded-full bg-white/85"
                    animate={phase === 'listening' || phase === 'speaking' ? { height: `${6 + v * 40}px` } : { height: 6 }}
                    transition={{ duration: 0.12 }}
                    style={{ height: 6 }}
                  />
                ))}
              </div>

              <div className="text-center min-h-[3.5rem] px-2">
                <p className="text-base sm:text-lg font-medium">{statusText[phase]}</p>
                {phase === 'listening' && (
                  <p className="text-sm text-white/70 mt-1">
                    {elapsed}s / 20s — speak now, tap the red button to send
                  </p>
                )}
                {busy && <p className="text-sm text-white/60 mt-1">Give her a second — she is working with real tools.</p>}
              </div>
            </div>

            {/* Bottom: transcript, controls, mic */}
            <div className="w-full max-w-2xl flex flex-col gap-3">
              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-red-500/20 border border-red-300/30 px-3 py-2 text-sm">
                  <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}

              {/* Live captions of this call */}
              {log.length > 0 && (
                <div className="max-h-32 sm:max-h-36 overflow-y-auto space-y-2 rounded-2xl bg-black/30 border border-white/10 p-3 shrink-0">
                  {log.slice(-8).map((m, i) => (
                    <p key={i} className={`text-sm leading-snug ${m.role === 'user' ? 'text-white/90' : 'text-white'}`}>
                      <span className="text-[10px] uppercase tracking-wider text-white/50 mr-2">{m.role === 'user' ? 'You' : agent.name.split(' ')[0]}</span>
                      {m.content}
                    </p>
                  ))}
                  <div ref={logEndRef} />
                </div>
              )}

              {/* Voice engine controls */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => setEngine((e) => (e === 'server' ? 'device' : 'server'))}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs transition-colors"
                  aria-pressed={engine === 'server'}
                  title={engine === 'server' ? 'StayEg AI voice (server) — click to switch to your device\u2019s Indian female voice' : 'Device voice (Indian female) — click to switch to the StayEg AI voice'}
                >
                  {engine === 'server' ? <Volume2 className="size-3.5" /> : <Smartphone className="size-3.5" />}
                  {engine === 'server' ? 'StayEg AI voice' : 'Device Indian voice'}
                </button>
                <button
                  onClick={() => setHandsFree((h) => !h)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${handsFree ? 'bg-green-500/25 border-green-300/40' : 'bg-white/10 hover:bg-white/20 border-white/15'}`}
                  aria-pressed={handsFree}
                  title="Hands-free: after every reply the mic opens automatically, like a phone call"
                >
                  {handsFree ? <Headphones className="size-3.5" /> : <HeadphoneOff className="size-3.5" />}
                  Hands-free {handsFree ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => setSpeed((s) => (s >= 1.15 ? 0.9 : Math.round((s + 0.15) * 100) / 100))}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs transition-colors"
                  title="Voice speed"
                >
                  Speed {speed}x
                </button>
                <button
                  onClick={() => setTextFallback((t) => !t)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs transition-colors"
                  aria-pressed={textFallback}
                  title="Type instead of speaking (also useful when the mic is blocked)"
                >
                  <Keyboard className="size-3.5" /> Type
                </button>
              </div>

              {textFallback && (
                <div className="flex gap-2">
                  <Input
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendText(); } }}
                    placeholder={`Type to ${agent.name.split(' ')[0]} — she still replies out loud`}
                    className="flex-1 bg-white/10 border-white/20 text-white placeholder:text-white/50"
                    aria-label={`Type a message to ${agent.name}`}
                    disabled={busy || phase === 'listening'}
                  />
                  <Button onClick={sendText} disabled={!textInput.trim() || busy || phase === 'listening'} className="bg-white text-gray-900 hover:bg-white/90">
                    Send
                  </Button>
                </div>
              )}

              {/* The mic */}
              <div className="flex justify-center pt-1 pb-2">{micVisual()}</div>

              <p className="text-[11px] text-white/55 text-center flex items-start justify-center gap-1.5 pb-1">
                <Info className="size-3 mt-0.5 shrink-0" aria-hidden />
                <span className="max-w-xl text-left">{VOICE_NOTE}</span>
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
