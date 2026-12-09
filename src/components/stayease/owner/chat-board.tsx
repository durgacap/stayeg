'use client';

/**
 * StayEg — Owner chat board ("Messages").
 * WhatsApp-like: conversation list on the left, live thread on the right.
 * Every tenant with a booking in the owner's PGs appears automatically.
 */

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Loader2, Search, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import ChatThread from '@/components/stayease/chat/chat-thread';

interface Conversation {
  id: string;
  name: string;
  phone: string | null;
  pgName: string | null;
  bedNumber: number | null;
  status: string;
  lastText: string;
  lastAt: string;
  unread: number;
}

function timeLabel(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function ChatBoard() {
  const { currentUser } = useAppStore();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);

  const { data: conversations, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-chat-conversations', currentUser?.id],
    queryFn: async () => {
      const res = await authFetch('/api/chat?mode=conversations');
      if (!res.ok) throw new Error('Failed');
      const json = await res.json();
      return json?.success ? (json.data as Conversation[]) : [];
    },
    refetchInterval: 15000,
    enabled: !!currentUser?.id,
  });

  const totalUnread = (conversations || []).reduce((sum, c) => sum + (c.unread || 0), 0);
  const list = (conversations || []).filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (c.name || '').toLowerCase().includes(q) || (c.pgName || '').toLowerCase().includes(q) || (c.phone || '').includes(q);
  });
  const active = list.find((c) => c.id === activeId) || (conversations || []).find((c) => c.id === activeId);

  const refreshBoth = () => {
    queryClient.invalidateQueries({ queryKey: ['owner-chat-conversations'] });
    refetch();
  };

  if (!currentUser) return null;

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {mobileThreadOpen && (
            <Button variant="ghost" size="icon" className="size-9 md:hidden" onClick={() => setMobileThreadOpen(false)} aria-label="Back">
              <ChevronLeft className="size-5" />
            </Button>
          )}
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-deep to-brand-teal text-white shadow-md shadow-brand-teal/20">
            <MessageCircle className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-foreground tracking-tight">Messages</h1>
            <p className="text-xs md:text-sm text-muted-foreground">Chat with your tenants — instant, in-app, no phone needed</p>
          </div>
        </div>
        {totalUnread > 0 && (
          <Badge className="bg-red-500 text-white border-0 shrink-0">{totalUnread} unread</Badge>
        )}
      </div>

      {/* Two-pane layout */}
      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4">
        {/* Conversation list */}
        <Card className={`overflow-hidden ${mobileThreadOpen ? 'hidden md:block' : 'block'}`}>
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tenants…" className="pl-9 h-9 rounded-full" aria-label="Search conversations" />
            </div>
          </div>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="py-14 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
            ) : isError ? (
              <div className="py-10 text-center">
                <p className="text-sm text-muted-foreground">Could not load conversations</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>Retry</Button>
              </div>
            ) : list.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-teal/10 mb-3">
                  <MessageCircle className="size-5 text-brand-teal" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {(conversations || []).length === 0 ? 'No tenants yet' : 'No matches'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {(conversations || []).length === 0
                    ? 'When tenants join your PG (QR scan or booking), they appear here for instant chat.'
                    : 'Try a different name, PG or phone.'}
                </p>
              </div>
            ) : (
              <div className="max-h-[62vh] overflow-y-auto divide-y divide-border/70">
                {list.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { setActiveId(c.id); setMobileThreadOpen(true); }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40 ${
                      activeId === c.id ? 'bg-brand-teal/5' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div className="flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white font-bold">
                        {(c.name || '?').charAt(0).toUpperCase()}
                      </div>
                      {c.unread > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-card">
                          {c.unread}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0">{timeLabel(c.lastAt)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.pgName}{c.bedNumber != null ? ` · bed #${c.bedNumber}` : ''}
                      </p>
                      <p className={`text-xs truncate mt-0.5 ${c.unread > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                        {c.lastText || 'Start the conversation'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Thread pane */}
        <div className={`min-h-[62vh] ${mobileThreadOpen ? 'block' : 'hidden md:block'}`}>
          {active ? (
            <ChatThread
              selfId={currentUser.id}
              otherUserId={active.id}
              otherName={active.name}
              otherSub={`${active.pgName}${active.bedNumber != null ? ` · bed #${active.bedNumber}` : ''} · ${active.phone || ''}`}
              otherPhone={active.phone}
              onBack={() => setMobileThreadOpen(false)}
              className="h-[70vh]"
            />
          ) : (
            <Card className="h-[62vh] flex items-center justify-center">
              <CardContent className="text-center px-6">
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal shadow-lg shadow-brand-teal/20 mb-4">
                  <MessageCircle className="size-6 text-white" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-foreground">Pick a conversation</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
                  Select a tenant on the left to chat instantly. Tenants get your messages as notifications in their app.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
