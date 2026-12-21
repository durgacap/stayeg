'use client';

/**
 * StayEg PUBLIC visitor assistant — floating chat widget for public pages.
 *
 * FOUNDER'S RULE: every conversation here is RECORDED server-side.
 * POST /api/public-assistant/chat persists the session and every message to
 * SQLite and fills a VisitorLead. The assistant asks for name / email / phone
 * first; whatever it has captured so far is surfaced to the visitor via the
 * small "Noting your details" line under the messages.
 *
 * API contract (backend already exists — do not change):
 *   POST /api/public-assistant/chat  { sessionId?, message, pageUrl? }
 *   -> { success, sessionId, reply, captured: { name, email, phone, intent } }
 *   -> errors: { success:false, error } with status 429 / 500
 *
 * Visibility: rendered once inside the app shell; this component renders
 * itself ONLY on public views and NEVER for ADMIN users (it self-hides).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, RotateCcw, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAppStore } from '@/store/use-app-store';
import type { AppView } from '@/lib/types';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

/** localStorage key for the public-chat session id (founder rule: recorded server-side). */
const SESSION_STORAGE_KEY = 'stayeg-public-chat-session';

/** Local-only greeting — NEVER sent to the API. */
const GREETING =
  'Hi! Welcome to StayEg. I can help you find a PG, list your PG with us, or join our team. How can I help you today?';

/** Honest offline-style failure bubble (no toast spam — the bubble is enough). */
const NETWORK_ERROR_REPLY =
  'Sorry, I could not reach the assistant right now. Please try again in a moment.';

/** Views where the public widget may appear (public traffic only). */
const PUBLIC_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  'LANDING',
  'PG_LISTING',
  'PG_DETAIL',
  'PG_DIRECTORY_DETAIL',
  'PRICING',
  'COMMUNITY',
  'ABOUT',
  'HELP',
  'HOW_IT_WORKS',
  'CONTACT',
  'TERMS',
  'PRIVACY',
  'SAFE_USE',
  'REFUND_POLICY',
  'BLOG_LIST',
  'BLOG_POST',
  'OWNER_CLAIM',
  'CLAIM_OFFER',
]);

/**
 * Thin custom scrollbar for the messages area (scrollbar-width / scrollbar-color
 * plus the WebKit equivalent). Rendered as a local <style> tag so this widget
 * stays fully self-contained (same pattern as admin-dashboard.tsx).
 */
const CHAT_SCROLL_CSS = `
.chat-scroll { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--muted-foreground) 35%, transparent) transparent; }
.chat-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.chat-scroll::-webkit-scrollbar-track { background: transparent; }
.chat-scroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--muted-foreground) 35%, transparent); border-radius: 9999px; }
`;

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface CapturedInfo {
  name: string | null;
  email: string | null;
  phone: string | null;
  intent: string;
}

let msgSeq = 0;
const nextMsgId = () => `public-chat-msg-${++msgSeq}`;
const makeGreeting = (): ChatMessage => ({ id: nextMsgId(), role: 'assistant', content: GREETING });

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function PublicChatWidget() {
  // Public-traffic visibility: view + role decide; the widget also shows for
  // logged-in users browsing public pages (e.g. COMMUNITY).
  const currentView = useAppStore((s) => s.currentView);
  const currentRole = useAppStore((s) => s.currentRole);

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [makeGreeting()]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [captured, setCaptured] = useState<CapturedInfo | null>(null);
  const [hasUnread, setHasUnread] = useState(false);

  // Mirrors for callbacks that must always see fresh values.
  const sessionIdRef = useRef<string | null>(null);
  const pendingRef = useRef(false);
  const openRef = useRef(false);
  const requestSeqRef = useRef(0);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);

  /* Restore a previous session id on mount (transcript itself lives server-side). */
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        sessionIdRef.current = saved;
        setSessionId(saved);
      }
    } catch {
      /* storage unavailable — start a fresh session */
    }
  }, []);

  /* Auto-scroll to the newest message whenever the transcript changes. */
  useEffect(() => {
    const el = scrollAnchorRef.current;
    if (el) el.scrollIntoView({ block: 'end' });
  }, [messages, pending]);

  const appendAssistantMessage = useCallback((content: string) => {
    setMessages((prev) => [...prev, { id: nextMsgId(), role: 'assistant', content }]);
  }, []);

  /* Open / close the panel (closing shows the FAB again; opening clears the dot). */
  const setOpenState = useCallback((value: boolean) => {
    openRef.current = value;
    setOpen(value);
    if (value) setHasUnread(false);
  }, []);

  const sendMessage = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || pendingRef.current) return;
      pendingRef.current = true;
      setPending(true);
      setMessages((prev) => [...prev, { id: nextMsgId(), role: 'user', content: text }]);

      const seq = ++requestSeqRef.current;
      // pageUrl is sent with the FIRST message of a session (the request that
      // creates the session server-side); undefined keys are dropped by JSON.stringify.
      const isNewSession = !sessionIdRef.current;

      try {
        const res = await fetch('/api/public-assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sessionIdRef.current || undefined,
            message: text,
            pageUrl: isNewSession ? window.location.pathname : undefined,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          sessionId?: string;
          reply?: string;
          captured?: CapturedInfo;
        };

        // A "New chat" click during the request discards the stale response.
        if (seq !== requestSeqRef.current) return;

        if (!res.ok || !data.success || typeof data.reply !== 'string') {
          throw new Error('public assistant request failed');
        }

        if (data.sessionId && data.sessionId !== sessionIdRef.current) {
          sessionIdRef.current = data.sessionId;
          setSessionId(data.sessionId);
          try {
            window.localStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
          } catch {
            /* storage unavailable — session still works in memory */
          }
        }

        if (data.captured) setCaptured(data.captured);
        appendAssistantMessage(data.reply);
        if (!openRef.current) setHasUnread(true);
      } catch {
        if (seq === requestSeqRef.current) {
          appendAssistantMessage(NETWORK_ERROR_REPLY);
          if (!openRef.current) setHasUnread(true);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          pendingRef.current = false;
          setPending(false);
        }
      }
    },
    [appendAssistantMessage]
  );

  /** Clear the session: forget the id, reset to the greeting. */
  const startNewChat = useCallback(() => {
    ++requestSeqRef.current; // invalidate any in-flight response
    pendingRef.current = false;
    setPending(false);
    sessionIdRef.current = null;
    setSessionId(null);
    setCaptured(null);
    setInput('');
    setMessages(() => [makeGreeting()]);
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      /* noop */
    }
  }, []);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || pendingRef.current) return;
    setInput('');
    void sendMessage(text);
  };

  /** "Noting your details" line — built safely from whatever the API captured. */
  const capturedParts = captured
    ? [captured.name, captured.email, captured.phone].filter(
        (part): part is string => typeof part === 'string' && part.trim().length > 0
      )
    : [];
  const capturedSummary = capturedParts.join(' | ');

  /* Public views only — never on admin surfaces and never for ADMIN users. */
  const isPublicView = PUBLIC_VIEWS.has(currentView);
  if (!isPublicView || currentRole === 'ADMIN') return null;

  return (
    <>
      <style>{CHAT_SCROLL_CSS}</style>

      {/* Floating launcher (bottom-right) */}
      <AnimatePresence>
        {!open && (
          <motion.div
            key="stayeg-public-chat-fab"
            className="fixed bottom-4 right-4 z-40"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <button
              type="button"
              onClick={() => setOpenState(true)}
              aria-label="Chat with StayEg assistant"
              aria-haspopup="dialog"
              className="relative flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white shadow-lg shadow-black/10 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/60"
            >
              <MessageCircle className="size-6" aria-hidden="true" />
              {hasUnread && (
                <span
                  className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full bg-brand-sage ring-2 ring-background"
                  aria-hidden="true"
                />
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat panel — full width minus margins on mobile, 360px from sm up */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="stayeg-public-chat-panel"
            className="fixed bottom-20 left-4 right-4 z-40 sm:left-auto sm:w-[360px]"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <Card
              role="dialog"
              aria-label="StayEg public assistant chat"
              className="flex max-h-[70vh] gap-0 overflow-hidden rounded-2xl border-border/40 bg-background p-0 shadow-lg shadow-black/10"
            >
              {/* Header — teal tinted */}
              <CardHeader className="border-b border-border/40 bg-brand-teal/10 px-4 py-3">
                <CardTitle className="text-base text-foreground">StayEg Assistant</CardTitle>
                <CardDescription className="text-xs">We usually reply instantly</CardDescription>
                <CardAction className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={startNewChat}
                    aria-label="Start a new chat"
                    className="size-8 rounded-full text-foreground/70 hover:text-foreground"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setOpenState(false)}
                    aria-label="Close chat window"
                    className="size-8 rounded-full text-foreground/70 hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </CardAction>
              </CardHeader>

              {/* Messages */}
              <div
                className="chat-scroll min-h-[160px] flex-1 space-y-3 overflow-y-auto px-4 py-4"
                aria-live="polite"
              >
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      'flex',
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                        message.role === 'user'
                          ? 'rounded-tr-sm bg-brand-teal text-white'
                          : 'rounded-tl-sm bg-muted text-foreground'
                      )}
                    >
                      {message.content}
                    </div>
                  </div>
                ))}

                {/* Typing indicator while the assistant reply is pending */}
                {pending && (
                  <div className="flex justify-start">
                    <div
                      className="rounded-2xl rounded-tl-sm bg-muted px-3.5 py-3"
                      role="status"
                      aria-label="Assistant is typing"
                    >
                      <span className="flex items-center gap-1">
                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.3s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.15s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70" />
                      </span>
                    </div>
                  </div>
                )}
                <div ref={scrollAnchorRef} aria-hidden="true" />
              </div>

              {/* Captured-details badge (founder rule made transparent to the visitor) */}
              {capturedSummary && (
                <p className="border-t border-border/40 px-4 py-2 text-[11px] text-muted-foreground">
                  Noting your details: {capturedSummary}
                </p>
              )}

              {/* Input row */}
              <form
                className="flex items-center gap-2 border-t border-border/40 p-3"
                onSubmit={handleSubmit}
              >
                <Input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Type your message..."
                  aria-label="Type your message"
                  maxLength={2000}
                  className="flex-1 rounded-full border-border/40 bg-background text-sm"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={pending || input.trim().length === 0}
                  aria-label="Send message"
                  className="size-9 shrink-0 rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white shadow-md shadow-black/10 hover:opacity-90"
                >
                  <Send className="size-4" aria-hidden="true" />
                </Button>
              </form>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
