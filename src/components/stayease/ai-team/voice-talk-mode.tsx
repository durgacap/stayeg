'use client';

/**
 * Talking Mode — a REAL voice conversation with an AI teammate, in a compact
 * SIDEBAR, not a full-window takeover.
 *
 * Founder's orders implemented here:
 *   1. SIMPLE SIDEBAR / POPUP: slides in from the right (mobile: full-width
 *      sheet) — the workplace stays visible and usable while you talk. No
 *      more full-screen capture.
 *   2. PRESS MIC -> SPEAK -> SEND: tap the mic to start, tap again to send,
 *      exactly like a voice note. Hands-free is optional, not forced.
 *   3. SOUTH INDIAN VOICE: Nitya speaks a Telugu female neural voice
 *      (te-IN-Shruti), the rest of the team speaks Indian English / Hindi /
 *      Kannada neural voices — free Microsoft Edge neural voices served by
 *      /api/ai/tts. No more generic AI voice-over.
 *   4. NATURAL, NOT OVER-EXPRESSIVE: the chat API gets mode:'voice' so she
 *      answers in 1-3 short spoken sentences, and playback pauses briefly
 *      between sentences like a real person breathing.
 *
 * How it works (all free, zero-cost APIs):
 *   1. Tap the mic -> the browser records you (MediaRecorder).
 *   2. Tap again to send -> server speech-to-text (/api/ai/asr) writes what
 *      you said.
 *   3. The agent thinks with her real tools (/api/ai-team/chat, mode=voice)
 *      and answers in plain human language; any tools she used show as chips.
 *   4. Her reply is spoken aloud through the Indian neural voice.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic, X, Loader2, Headphones, HeadphoneOff, Volume2, Smartphone,
  Keyboard, Square, Sparkles, AlertTriangle, Wrench, Phone,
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
  tools?: string[];
}

interface VoiceTalkModeProps {
  open: boolean;
  agent: AgentDef;
  language: string;
  /** Existing chat session so the agent remembers the conversation. */
  history: TalkMsg[];
  /** Commit a completed voice exchange into the hub chat + activity feed. */
  onExchange: (user: string, reply: string, tools?: string[]) => void;
  onClose: () => void;
}

const MAX_RECORD_MS = 20000;

/** Saved talking-mode preferences (hands-free, voice engine, speed). */
function readPrefs(): { handsFree: boolean; engine: VoiceEngine; speed: number } {
  if (typeof window === 'undefined') return { handsFree: false, engine: 'server', speed: 0.95 };
  try {
    const hf = window.sessionStorage.getItem('stayeg-talk-handsfree');
    const eng = window.sessionStorage.getItem('stayeg-talk-engine');
    const sp = window.sessionStorage.getItem('stayeg-talk-speed');
    const parsedSpeed = sp ? Number(JSON.parse(sp)) || 0.95 : 0.95;
    return {
      handsFree: hf ? JSON.parse(hf) === true : false,
      engine: eng && JSON.parse(eng) === 'device' ? 'device' : 'server',
      speed: Math.min(1.5, Math.max(0.8, parsedSpeed)),
    };
  } catch {
    return { handsFree: false, engine: 'server', speed: 0.95 };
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
    // mode:'voice' makes her answer in short, natural spoken sentences.
    // The talk session is self-contained: seeded from the console history when
    // the sidebar opened, then grown here.
    const convo = withUser.slice(-16);
    let reply = '';
    let tools: string[] | undefined;
    try {
      const res = await authFetch('/api/ai-team/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: agent.id,
          messages: convo.map((m) => ({ role: m.role, content: m.content })),
          language,
          channel: 'web',
          mode: 'voice',
        }),
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean; reply?: string; toolCalls?: string[] } | null;
      if (data && typeof data.reply === 'string' && data.reply.trim()) reply = data.reply.trim();
      if (data && Array.isArray(data.toolCalls) && data.toolCalls.length > 0) tools = data.toolCalls.map(String);
    } catch { /* handled below */ }

    if (gen !== genRef.current) return; // founder interrupted / closed

    if (!reply) {
      setError(`${agent.name.split(' ')[0]} could not reply right now — check the connection and try again.`);
      setPhase('idle');
      return;
    }

    const withReply: TalkMsg[] = [...localRef.current, { role: 'assistant' as const, content: reply, tools }];
    localRef.current = withReply;
    setLog(withReply);
    onExchange(said, reply, tools);

    // Speak the reply out loud with the Indian neural voice.
    setPhase('speaking');
    const used = await speakText(reply, engineRef.current, agent.voice || 'indian-english', speedRef.current, (a) => { audioElRef.current = a; });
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
        releaseStream();
        void processRecording();
      };
      recorderRef.current = rec;
      rec.start();
      setPhase('listening');
      startedAtRef.current = Date.now();

      // Live mic level meter — real sound pressure, no fake.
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

  // When the sidebar opens, seed the conversation with the console chat
  // history so the agent remembers everything said in the console. Ref write
  // in an effect (never during render); the log display starts clean.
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
    idle: log.length > 0 ? 'Tap the mic to reply' : `Tap the mic and speak to ${agent.name.split(' ')[0]}`,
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
          className="size-16 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-xl ring-4 ring-red-500/30"
          aria-label="Stop and send your voice message"
        >
          <Square className="size-6 fill-current" />
        </Button>
      );
    }
    if (busy) {
      return (
        <Button disabled className="size-16 rounded-full bg-muted text-foreground shadow-xl" aria-label="Processing">
          <Loader2 className="size-6 animate-spin" />
        </Button>
      );
    }
    return (
      <Button
        onClick={micClick}
        className="size-16 rounded-full bg-brand-teal hover:bg-brand-teal/90 text-white shadow-xl ring-4 ring-brand-teal/30"
        aria-label={phase === 'speaking' ? 'Interrupt and speak' : 'Start talking'}
      >
        <Mic className="size-6" />
      </Button>
    );
  };

  const serverVoiceLabel = agent.id === 'nitya' ? 'Nithya Telugu voice' : 'Indian voice';

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          className="fixed inset-y-0 right-0 z-[90] w-full sm:w-[400px] sm:max-w-[92vw] flex flex-col bg-background sm:rounded-l-3xl border-l border-border shadow-2xl overflow-hidden"
          role="dialog"
          aria-label={`Talking mode with ${agent.name} — sidebar`}
        >
          {/* Header */}
          <div className={`bg-gradient-to-r ${agent.color} px-4 py-3 flex items-center gap-3 shrink-0 text-white`}>
            <div className="size-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0" aria-hidden>
              <Sparkles className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight flex items-center gap-2">
                {agent.name}
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide bg-white/20 rounded-full px-2 py-0.5">
                  <span className={`size-1.5 rounded-full ${phase === 'listening' ? 'bg-red-300 animate-pulse' : 'bg-green-300'}`} />
                  {phase === 'listening' ? 'Listening' : 'Talking Mode'}
                </span>
              </p>
              <p className="text-[11px] text-white/80 truncate flex items-center gap-1">
                <Phone className="size-2.5" /> {agent.role}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="text-white hover:bg-white/20 rounded-full h-9 w-9 p-0 shrink-0"
              aria-label="Close talking mode"
            >
              <X className="size-5" />
            </Button>
          </div>

          {/* Transcript — the workplace stays usable behind this sidebar */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
            {log.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-muted-foreground py-10">
                <div className={`size-16 rounded-full bg-gradient-to-br ${agent.color} flex items-center justify-center shadow-lg`} aria-hidden>
                  <Sparkles className="size-7 text-white" />
                </div>
                <p className="text-sm font-medium text-foreground mt-1">Press the mic, speak, press again to send.</p>
                <p className="text-xs">{agent.name.split(' ')[0]} answers out loud in her South Indian voice. Short and natural — like a real call.</p>
              </div>
            )}
            {log.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${m.role === 'user' ? 'bg-brand-teal text-white rounded-br-md' : 'bg-muted rounded-bl-md'}`}>
                  <span className="text-[10px] uppercase tracking-wider opacity-60 mr-2">{m.role === 'user' ? 'You' : agent.name.split(' ')[0]}</span>
                  {m.content}
                  {m.tools && m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {m.tools.map((t, ti) => (
                        <span key={ti} className="inline-flex items-center gap-1 rounded-full bg-background/70 border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                          <Wrench className="size-2.5" /> {t.replace(/_/g, ' ')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {/* Mic meter while listening */}
            {phase === 'listening' && (
              <div className="flex items-end justify-center gap-1 h-8" aria-hidden>
                {levels.map((v, i) => (
                  <motion.span
                    key={i}
                    className="w-1.5 rounded-full bg-red-500"
                    animate={{ height: `${4 + v * 26}px` }}
                    transition={{ duration: 0.12 }}
                    style={{ height: 4 }}
                  />
                ))}
              </div>
            )}
            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}
            <div ref={logEndRef} />
          </div>

          {/* Bottom dock: status, controls, mic */}
          <div className="shrink-0 border-t border-border bg-background px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
            <div className="text-center min-h-[2.5rem]">
              <p className="text-sm font-medium">{statusText[phase]}</p>
              {phase === 'listening' && (
                <p className="text-xs text-muted-foreground">{elapsed}s / 20s — tap the red button to send</p>
              )}
              {busy && <p className="text-xs text-muted-foreground">Give her a second — she is working with real tools.</p>}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() => setEngine((e) => (e === 'server' ? 'device' : 'server'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted hover:bg-muted/70 border border-border px-3 py-1.5 text-xs transition-colors"
                aria-pressed={engine === 'server'}
                title={engine === 'server' ? `${serverVoiceLabel} (server) — click to switch to your device's own Indian voice` : 'Device voice — click to switch to the StayEg Indian neural voice'}
              >
                {engine === 'server' ? <Volume2 className="size-3.5" /> : <Smartphone className="size-3.5" />}
                {engine === 'server' ? serverVoiceLabel : 'Device voice'}
              </button>
              <button
                onClick={() => setHandsFree((h) => !h)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${handsFree ? 'bg-green-500/15 border-green-500/40 text-green-700 dark:text-green-300' : 'bg-muted hover:bg-muted/70 border-border'}`}
                aria-pressed={handsFree}
                title="Hands-free: after every reply the mic opens automatically, like a phone call"
              >
                {handsFree ? <Headphones className="size-3.5" /> : <HeadphoneOff className="size-3.5" />}
                Hands-free {handsFree ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => setSpeed((s) => (s >= 1.15 ? 0.85 : Math.round((s + 0.1) * 100) / 100))}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted hover:bg-muted/70 border border-border px-3 py-1.5 text-xs transition-colors"
                title="Voice speed — 0.95x sounds the most natural"
              >
                Speed {speed}x
              </button>
              <button
                onClick={() => setTextFallback((t) => !t)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${textFallback ? 'bg-brand-teal/10 border-brand-teal/40 text-brand-teal' : 'bg-muted hover:bg-muted/70 border-border'}`}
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
                  className="flex-1"
                  aria-label={`Type a message to ${agent.name}`}
                  disabled={busy || phase === 'listening'}
                />
                <Button onClick={sendText} disabled={!textInput.trim() || busy || phase === 'listening'} className="bg-brand-teal hover:bg-brand-teal/90 text-white">
                  Send
                </Button>
              </div>
            )}

            <div className="flex justify-center pt-1">{micVisual()}</div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
