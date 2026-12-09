'use client';

/**
 * StayEg — shared Owner ↔ Tenant chat thread.
 * Used by the owner chat board, the tenant detail panel and the tenant
 * support page. Polls every 5s so new messages appear without a refresh.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, Loader2, ArrowLeft, MessageCircle, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authFetch } from '@/lib/api-client';

export interface ChatThreadMessage {
  rowId: string;
  from: string;
  fromSide: 'owner' | 'tenant';
  text: string;
  at: string;
  seen: boolean;
}

export default function ChatThread({
  selfId,
  otherUserId,
  otherName,
  otherSub,
  otherPhone,
  onBack,
  className,
}: {
  selfId: string;
  otherUserId: string;
  otherName: string;
  otherSub?: string;
  otherPhone?: string | null;
  onBack?: () => void;
  className?: string;
}) {
  const [messages, setMessages] = useState<ChatThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`/api/chat?mode=thread&withUserId=${encodeURIComponent(otherUserId)}`);
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setMessages((json.data.messages || []) as ChatThreadMessage[]);
        setError('');
      } else {
        setError(json?.error || 'Chat unavailable');
      }
    } catch {
      setError('Chat unavailable');
    } finally {
      setLoading(false);
    }
  }, [otherUserId]);

  // Initial load + 5s polling (stops on unmount)
  useEffect(() => {
    setLoading(true);
    load().then(() => scrollToBottom(false));
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 5000);
    return () => clearInterval(iv);
  }, [load, scrollToBottom]);

  // New messages → scroll
  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toUserId: otherUserId, text }),
      });
      if (res.ok) {
        setDraft('');
        await load();
      } else {
        const j = await res.json().catch(() => null);
        setError(j?.error || 'Could not send');
      }
    } finally {
      setSending(false);
    }
  };

  const timeLabel = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  /* WhatsApp escape hatch — continue the same conversation outside the app
     when either side prefers WhatsApp. Real number from the profile, never faked. */
  const waPhone = (otherPhone || '').replace(/\D/g, '');
  const openWhatsApp = () => {
    if (!waPhone) return;
    const text = encodeURIComponent(`Hi ${(otherName || '').split(' ')[0]}, this is about your stay — from StayEg chat.`);
    window.open(`https://wa.me/${waPhone}?text=${text}`, '_blank');
  };

  return (
    <div className={`flex flex-col h-full min-h-0 rounded-2xl border border-border bg-card overflow-hidden ${className || ''}`}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-muted/40 shrink-0">
        {onBack && (
          <Button variant="ghost" size="icon" className="size-8 shrink-0 md:hidden" onClick={onBack} aria-label="Back to conversations">
            <ArrowLeft className="size-4" />
          </Button>
        )}
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white text-sm font-bold" aria-hidden="true">
          {(otherName || '?').charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground truncate">{otherName || 'Chat'}</p>
          {otherSub && <p className="text-xs text-muted-foreground truncate">{otherSub}</p>}
        </div>
        {waPhone && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 h-8 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
            onClick={openWhatsApp}
            aria-label={`Open WhatsApp chat with ${otherName}`}
            title="Continue on WhatsApp"
          >
            <Phone className="size-3.5 mr-1.5" aria-hidden="true" />
            <span className="text-xs hidden sm:inline">WhatsApp</span>
          </Button>
        )}
        <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground shrink-0">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
          </span>
          live
        </span>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2.5">
        {loading ? (
          <div className="h-full flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
        ) : error && messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2">
            <MessageCircle className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground max-w-[220px]">{error}</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2">
            <div className="flex size-12 items-center justify-center rounded-full bg-brand-teal/10">
              <MessageCircle className="size-5 text-brand-teal" />
            </div>
            <p className="text-sm font-medium text-foreground">No messages yet</p>
            <p className="text-xs text-muted-foreground max-w-[240px]">Say hello — ask about rent, repairs or check-in details. Messages are instant.</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.from === selfId;
            return (
              <div key={m.rowId} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[78%] sm:max-w-[64%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                  mine
                    ? 'bg-gradient-to-br from-brand-deep to-brand-teal text-white rounded-br-md'
                    : 'bg-muted text-foreground rounded-bl-md'
                }`}>
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                  <p className={`mt-0.5 text-[10px] ${mine ? 'text-white/70' : 'text-muted-foreground'}`}>
                    {timeLabel(m.at)}
                    {mine && (m.seen ? ' · seen' : ' · sent')}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border p-3 flex items-center gap-2 shrink-0 bg-muted/30">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder="Type a message…"
          className="flex-1 rounded-full"
          aria-label="Message"
        />
        <Button
          onClick={send}
          disabled={!draft.trim() || sending}
          size="icon"
          className="size-10 rounded-full shrink-0 bg-gradient-to-r from-brand-deep to-brand-teal text-white"
          aria-label="Send message"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  );
}
