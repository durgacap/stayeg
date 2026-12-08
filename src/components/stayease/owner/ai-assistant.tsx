'use client';

/**
 * StayEg AI — floating FAB + slide-in chat panel for PG owners.
 *
 * Backend contracts:
 *   POST /api/ai/chat  -> not used here; we call POST /api/ai-chat
 *   POST /api/ai-chat  { messages:[{role,content}], language:'en'|'kn'|'te'|'hi', context:'owner' }
 *                      -> { success, reply, actions?:[{type:'navigate',view,label?}], fallback? }
 *                      May take 10-60s (agentic) — a friendly "thinking" state covers it.
 *   POST /api/ai/tts   { text } -> audio/wav bytes (cached per text, revoked on unmount)
 *   POST /api/ai/asr   { audioBase64 } -> { success, text }
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic, Send, Bot, User, Sparkles, Square, Volume2, VolumeX, X,
} from 'lucide-react';
import { authFetch } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppStore } from '@/store/use-app-store';
import { toast } from '@/lib/toast';
import type { AppView } from '@/lib/types';

/* ------------------------------------------------------------------ */
/* Module-level audio singleton + TTS blob cache                       */
/* ------------------------------------------------------------------ */

/** Only one sound at a time: starting a new reply stops the previous one. */
let currentAudio: HTMLAudioElement | null = null;
/** Blob object-URL cache keyed by the reply text (avoids re-fetching TTS). */
const ttsCache = new Map<string, string>();

function playAudioUrl(url: string) {
  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.src = '';
    }
    const audio = new Audio(url);
    currentAudio = audio;
    audio.play().catch(() => { /* autoplay guards — stay silent */ });
  } catch { /* silent */ }
}

/* ------------------------------------------------------------------ */
/* Static config                                                       */
/* ------------------------------------------------------------------ */

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  time?: string;
  actions?: { type: string; view: string; label?: string }[];
}

const LANGUAGES: { code: 'en' | 'kn' | 'te' | 'hi'; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'hi', label: 'हिन्दी' },
];

const LANGUAGE_STORAGE_KEY = 'stayeg_ai_language';
const VOICE_STORAGE_KEY = 'stayeg_ai_voice';

/** Views the backend is allowed to navigate the owner to. */
const OWNER_ACTION_VIEWS: ReadonlySet<string> = new Set([
  'OWNER_DASHBOARD', 'OWNER_PGS', 'OWNER_ROOMS', 'OWNER_TENANTS', 'OWNER_RENT',
  'OWNER_COMPLAINTS', 'OWNER_MENU', 'OWNER_INVENTORY', 'OWNER_EXPENSES',
  'OWNER_ANNOUNCEMENTS', 'OWNER_QR', 'OWNER_PG_SETTINGS', 'OWNER_WORKERS',
  'OWNER_VENDORS',
]);

const ACTION_VIEW_LABELS: Record<string, string> = {
  OWNER_DASHBOARD: 'Open Dashboard',
  OWNER_PGS: 'Open My PGs',
  OWNER_ROOMS: 'Open Rooms & Beds',
  OWNER_TENANTS: 'Open Tenants',
  OWNER_RENT: 'Open Rent',
  OWNER_COMPLAINTS: 'Open Complaints',
  OWNER_MENU: 'Open Daily Menu',
  OWNER_INVENTORY: 'Open Inventory',
  OWNER_EXPENSES: 'Open Expense Diary',
  OWNER_ANNOUNCEMENTS: 'Open Announcements',
  OWNER_QR: 'Open QR Check-in',
  OWNER_PG_SETTINGS: 'Open PG Settings',
  OWNER_WORKERS: 'Open Staff',
  OWNER_VENDORS: 'Open Vendors',
};

const QUICK_PROMPTS = [
  'Show my summary',
  'Who is due for rent?',
  'Add expense',
  'Approve pending tenants',
  'Daily menu',
  'Send announcement',
];

const WELCOME: ChatMessage = {
  role: 'assistant',
  content:
    'Hello! I am your StayEg assistant. Ask me anything about your PG — rooms, rent, tenants, expenses or complaints. You can also type or speak in Kannada, Telugu or Hindi.',
};

/** Render **bold** and bullet lines from the assistant reply as plain JSX. */
function ReplyBody({ content }: { content: string }) {
  return (
    <>
      {content.split('\n').map((line, i) => (
        <p key={i} className={line === '' ? 'h-2' : 'whitespace-pre-wrap'}>
          {line.split('**').map((part, j) => (j % 2 === 1 ? <strong key={j}>{part}</strong> : part))}
        </p>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function AIAssistant() {
  const { isAIChatOpen, setAIChatOpen, setCurrentView } = useAppStore();

  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [language, setLanguage] = useState<'en' | 'kn' | 'te' | 'hi'>('en');
  const [voiceOn, setVoiceOn] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Restore persisted preferences once on mount. */
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLang && ['en', 'kn', 'te', 'hi'].includes(savedLang)) {
        setLanguage(savedLang as 'en' | 'kn' | 'te' | 'hi');
      }
      const savedVoice = localStorage.getItem(VOICE_STORAGE_KEY);
      if (savedVoice !== null) setVoiceOn(savedVoice === 'on');
    } catch { /* storage unavailable */ }
  }, []);

  /* Cleanup on unmount: stop audio + mic, revoke cached object URLs. */
  useEffect(() => () => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (recordTimerRef.current) clearTimeout(recordTimerRef.current);
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    ttsCache.forEach((url) => { try { URL.revokeObjectURL(url); } catch { /* noop */ } });
    ttsCache.clear();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  useEffect(() => {
    if (isAIChatOpen) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isAIChatOpen]);

  /* ---------------- speech output (TTS) ---------------- */

  const speak = useCallback(async (text: string) => {
    const cached = ttsCache.get(text);
    if (cached) {
      playAudioUrl(cached);
      return;
    }
    try {
      const res = await authFetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return; // TTS failure is silent by design
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      ttsCache.set(text, url);
      playAudioUrl(url);
    } catch { /* silent — never toast-spam on TTS */ }
  }, []);

  /* ---------------- send / receive ---------------- */

  const sendMessage = useCallback(async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || isThinking) return;

    const userMsg: ChatMessage = { role: 'user', content: text, time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) };
    const history = [
      ...messages.map(({ role, content }) => ({ role, content })),
      { role: 'user' as const, content: text },
    ];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);

    try {
      const res = await authFetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, language, context: 'owner' }),
      });
      if (!res.ok) throw new Error('AI request failed');
      const data = await res.json();
      const reply: string = data?.reply || 'Sorry, I could not answer that. Please try again.';
      const actions: ChatMessage['actions'] = Array.isArray(data?.actions)
        ? data.actions.filter(
            (a: { type?: string; view?: string }) =>
              a?.type === 'navigate' && typeof a.view === 'string' && OWNER_ACTION_VIEWS.has(a.view)
          )
        : undefined;
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: reply,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        actions,
      }]);
      if (voiceOn) speak(reply);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, something went wrong while reaching the assistant. Please try again.',
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  }, [messages, isThinking, language, voiceOn, speak, input]);

  /* Always-current handle so async callbacks (e.g. ASR onstop) never use a
     stale conversation history. */
  const sendMessageRef = useRef(sendMessage);
  useEffect(() => { sendMessageRef.current = sendMessage; }, [sendMessage]);

  /* ---------------- voice input (ASR) ---------------- */

  const blobToBase64 = async (blob: Blob): Promise<string> => {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(binary);
  };

  const transcribeAndSend = async (blob: Blob) => {
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await authFetch('/api/ai/asr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64 }),
      });
      if (!res.ok) throw new Error('ASR failed');
      const data = await res.json();
      const text: string = (data?.text || '').trim();
      if (!text) throw new Error('Empty transcription');
      setInput(text);
      sendMessageRef.current(text); // auto-send the transcribed question
    } catch {
      toast.error('Voice input failed, please type');
    }
  };

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') rec.stop();
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecording(false);
        const blob = new Blob(recordChunksRef.current, { type: mimeType || 'audio/webm' });
        recordChunksRef.current = [];
        if (blob.size > 0) transcribeAndSend(blob);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      // Hard cap at 30 seconds so a forgotten mic never records forever.
      recordTimerRef.current = setTimeout(() => stopRecording(), 30_000);
    } catch {
      toast.error('Voice input failed, please type');
    }
  };

  /* ---------------- navigation actions ---------------- */

  const navigateTo = (view: string) => {
    setCurrentView(view as AppView);
    setAIChatOpen(false);
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    try { localStorage.setItem(VOICE_STORAGE_KEY, next ? 'on' : 'off'); } catch { /* noop */ }
    if (!next && currentAudio) {
      currentAudio.pause();
      currentAudio.src = '';
    }
  };

  const changeLanguage = (code: 'en' | 'kn' | 'te' | 'hi') => {
    setLanguage(code);
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, code); } catch { /* noop */ }
  };

  return (
    <>
      {/* Floating FAB */}
      <AnimatePresence>
        {!isAIChatOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            onClick={() => setAIChatOpen(true)}
            // Mobile: sit ABOVE the bottom nav (~72px + safe-area) so the
            // nav's rightmost tab stays tappable; desktop keeps original spot.
            className="fixed bottom-24 right-4 sm:bottom-6 sm:right-6 z-50 bg-gradient-to-r from-brand-deep to-brand-teal text-white size-14 rounded-full shadow-lg hover:shadow-xl flex items-center justify-center transition-shadow"
            aria-label="Open StayEg AI assistant"
          >
            <Bot className="size-6" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Panel */}
      <AnimatePresence>
        {isAIChatOpen && (
          <motion.div
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full sm:max-w-md bg-card shadow-2xl border-l flex flex-col"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-brand-deep to-brand-teal text-white p-4 pb-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="bg-white/20 p-2 rounded-xl">
                  <Bot className="size-5" />
                </div>
                <div>
                  <h3 className="font-semibold">StayEg AI</h3>
                  <p className="text-xs text-white/80 flex items-center gap-1">
                    <span className="size-1.5 bg-green-400 rounded-full animate-pulse" />
                    Online · answers in your language
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost" size="icon"
                  onClick={toggleVoice}
                  className="text-white hover:bg-white/20"
                  title={voiceOn ? 'Voice replies on — tap to mute' : 'Voice replies off — tap to unmute'}
                  aria-label={voiceOn ? 'Mute voice replies' : 'Unmute voice replies'}
                >
                  {voiceOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
                </Button>
                <Button
                  variant="ghost" size="icon"
                  onClick={() => setAIChatOpen(false)}
                  className="text-white hover:bg-white/20"
                  aria-label="Close assistant"
                >
                  <X className="size-5" />
                </Button>
              </div>
            </div>

            {/* Language selector */}
            <div className="px-4 py-2.5 border-b bg-background/60 flex items-center gap-1.5 flex-wrap shrink-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-0.5">Language</span>
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => changeLanguage(l.code)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === l.code
                      ? 'bg-brand-teal text-white'
                      : 'bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                  }`}
                >
                  {l.label}
                </button>
              ))}
              <button
                type="button"
                disabled
                title="Tamil, Marathi and more are coming soon"
                className="rounded-full px-2.5 py-1 text-xs font-medium bg-muted/60 text-muted-foreground/60 cursor-not-allowed"
              >
                More soon
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 [scrollbar-width:thin]">
              {messages.map((msg, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div className={`shrink-0 size-8 rounded-full flex items-center justify-center ${
                    msg.role === 'assistant'
                      ? 'bg-gradient-to-br from-brand-deep to-brand-teal text-white'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {msg.role === 'assistant' ? <Bot className="size-4" /> : <User className="size-4" />}
                  </div>
                  <div className={`max-w-[85%] space-y-1.5 ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                    <div className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-emerald-500 text-white rounded-tr-sm shadow-sm'
                        : 'bg-card border border-border rounded-tl-sm shadow-sm'
                    }`}>
                      <ReplyBody content={msg.content} />
                      <p className={`text-[10px] mt-1 ${msg.role === 'user' ? 'text-white/70' : 'text-muted-foreground'}`}>
                        {msg.time}
                      </p>
                    </div>
                    {/* Navigate actions */}
                    {msg.role === 'assistant' && msg.actions && msg.actions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.actions.map((a, i) => (
                          <button
                            key={`${a.view}-${i}`}
                            type="button"
                            onClick={() => navigateTo(a.view)}
                            className="inline-flex items-center gap-1 rounded-lg border border-brand-teal/40 bg-transparent px-2.5 py-1.5 text-xs font-medium text-brand-teal hover:bg-brand-teal/10 transition-colors"
                          >
                            <Sparkles className="size-3" />
                            {a.label || ACTION_VIEW_LABELS[a.view] || 'Open'}
                          </button>
                        ))}
                      </div>
                    )}
                    {/* Per-message replay */}
                    {msg.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => speak(msg.content)}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors w-fit"
                        title="Play this reply aloud"
                      >
                        <Volume2 className="size-3" /> Play
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}

              {/* Thinking indicator — three bouncing dots */}
              {isThinking && (
                <div className="flex gap-2">
                  <div className="shrink-0 size-8 rounded-full flex items-center justify-center bg-gradient-to-br from-brand-deep to-brand-teal text-white">
                    <Bot className="size-4" />
                  </div>
                  <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-3.5 py-3 flex items-center gap-1.5" title="This can take up to a minute for bigger questions">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="size-2 rounded-full bg-brand-teal animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                    <span className="text-xs text-muted-foreground ml-1.5">Thinking…</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick prompts */}
            <div className="px-4 pt-2 border-t shrink-0">
              <div className="flex gap-1.5 flex-wrap pb-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isThinking}
                    onClick={() => sendMessage(prompt)}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 transition-colors disabled:opacity-50"
                  >
                    <Sparkles className="size-3" />
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Input row (fixed at panel bottom) */}
            <div className="p-3 border-t shrink-0 bg-background/80">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={isThinking}
                  className={`shrink-0 relative overflow-visible ${
                    isRecording ? 'border-red-300 text-red-600 hover:bg-red-50' : ''
                  }`}
                  title={isRecording ? 'Recording… tap to stop' : 'Speak your question'}
                  aria-label={isRecording ? 'Stop recording' : 'Start voice input'}
                >
                  {isRecording ? (
                    <>
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-60" aria-hidden="true" />
                      <Square className="size-4 relative" />
                    </>
                  ) : (
                    <Mic className="size-4" />
                  )}
                </Button>
                <Input
                  ref={inputRef}
                  placeholder={isRecording ? 'Listening… speak now' : 'Ask about rent, tenants, expenses…'}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') sendMessage(); }}
                  className="flex-1"
                />
                <Button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || isThinking}
                  className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white shrink-0"
                  aria-label="Send message"
                >
                  <Send className="size-4" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
                Big questions can take up to a minute — the dots mean I am working on it.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
