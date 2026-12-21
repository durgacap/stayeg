'use client';

/**
 * StayEg HQ — Visitor Inbox (admin).
 *
 * Two tabs driven by the public assistant's recorded data:
 *  - Chats: every visitor session recorded by the public assistant, with a
 *    right-side sheet showing the FULL transcript plus the captured lead.
 *  - Leads: contact details captured during chats, with a status pipeline
 *    (New → Contacted → Qualified → Converted → Closed) editable inline.
 *
 * All data comes live from the admin APIs via authFetch — no mock data.
 */

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Inbox, MessageSquare, Loader2, RefreshCw, Mail, Phone, MapPin,
  StickyNote, ChevronDown, User, Clock,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';

// ────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────

type ChatIntent = 'TENANT' | 'PG_OWNER' | 'JOB_SEEKER' | 'GENERAL' | 'UNKNOWN' | string;
type ChatSessionStatus = 'ACTIVE' | 'DETAILS_CAPTURED' | 'CLOSED' | string;
type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED' | 'CLOSED' | string;

interface PublicChatSession {
  id: string;
  visitorName?: string | null;
  visitorEmail?: string | null;
  visitorPhone?: string | null;
  intent?: ChatIntent;
  status?: ChatSessionStatus;
  messageCount?: number;
  pageUrl?: string | null;
  lastMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
  leadStatus?: LeadStatus | null;
}

interface PublicChatMessage {
  id: string;
  role: 'user' | 'assistant' | string;
  content: string;
  createdAt?: string;
}

interface ChatLead {
  id: string;
  type?: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  details?: string | null;
  notes?: string | null;
  status?: LeadStatus;
  createdAt?: string;
  updatedAt?: string;
}

interface SessionsResponse {
  success?: boolean;
  sessions: PublicChatSession[];
  counts: { total: number; tenants: number; pgOwners: number; jobSeekers: number; withContact: number };
}

interface ChatDetailResponse {
  success?: boolean;
  session: PublicChatSession & { messages?: PublicChatMessage[] };
  lead: ChatLead | null;
}

interface LeadRow extends ChatLead {
  sessionId?: string | null;
}

interface LeadsResponse {
  success?: boolean;
  leads: LeadRow[];
  counts: { total: number; tenants: number; pgOwners: number; jobSeekers: number; newOnes: number };
}

// ────────────────────────────────────────────────────────────
// Constants & helpers
// ────────────────────────────────────────────────────────────

/** Intent badge — teal/sage for tenants, amber for PG owners, violet for job
 * seekers, neutral otherwise. No blue/indigo anywhere. */
const INTENT_BADGE: Record<string, { label: string; className: string }> = {
  TENANT: { label: 'Tenant', className: 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' },
  PG_OWNER: { label: 'PG Owner', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
  JOB_SEEKER: { label: 'Job Seeker', className: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20' },
  GENERAL: { label: 'General', className: 'bg-muted text-muted-foreground border-transparent' },
  UNKNOWN: { label: 'Unknown', className: 'bg-muted text-muted-foreground border-transparent' },
};

const SESSION_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  DETAILS_CAPTURED: { label: 'Details captured', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
  ACTIVE: { label: 'Chatting', className: 'bg-muted text-muted-foreground border-transparent' },
  CLOSED: { label: 'Closed', className: 'bg-muted text-muted-foreground border-transparent' },
};

const LEAD_STATUSES: { value: string; label: string }[] = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'CLOSED', label: 'Closed' },
];

function intentBadge(intent?: ChatIntent) {
  return INTENT_BADGE[intent || 'UNKNOWN'] || INTENT_BADGE.UNKNOWN;
}

function sessionStatusBadge(status?: ChatSessionStatus) {
  return SESSION_STATUS_BADGE[status || 'ACTIVE'] || SESSION_STATUS_BADGE.ACTIVE;
}

function visitorName(s?: PublicChatSession | null): string {
  return (s?.visitorName || '').trim() || 'Unknown visitor';
}

/** Short human date, e.g. "3 Feb, 14:32". */
function shortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function ts(iso?: string | null): number {
  const t = iso ? new Date(iso).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
}

/** Parse the lead `details` JSON string into safe [key, value] pairs.
 * Returns [] on any failure — never throws. */
function parseDetails(raw?: string | null): [string, string][] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    return (Object.entries(parsed as Record<string, unknown>) as [string, unknown][])
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
      .map(([k, v]) => [
        k,
        typeof v === 'object' ? JSON.stringify(v) : String(v),
      ]);
  } catch {
    return [];
  }
}

/** "move_in_date" → "Move in date" */
function humanizeKey(key: string): string {
  return key.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

// ────────────────────────────────────────────────────────────
// Small shared pieces
// ────────────────────────────────────────────────────────────

function StatChip({ label, value }: { label: string; value: number | string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground">
      <span className="font-semibold text-foreground">{value}</span>
      {label}
    </span>
  );
}

function EmptyState({ title }: { title: string }) {
  return (
    <div className="py-12 text-center text-muted-foreground">
      <Inbox className="size-10 mx-auto mb-2 opacity-50" />
      <p className="text-sm">{title}</p>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-10 text-center text-muted-foreground">
      <p className="text-sm mb-3">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
        <RefreshCw className="size-3.5" /> Retry
      </Button>
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border p-3">
          <Skeleton className="size-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Main view
// ────────────────────────────────────────────────────────────

export function AdminInboxView() {
  const [tab, setTab] = useState<'chats' | 'leads'>('chats');
  const { data: sessionsData, isLoading: sessionsLoading, isError: sessionsError, refetch: refetchSessions } =
    useQuery<SessionsResponse>({
      queryKey: ['admin-public-chats'],
      queryFn: async () => {
        const res = await authFetch('/api/admin/public-chats');
        if (!res.ok) throw new Error('Failed to load visitor chats');
        return res.json() as Promise<SessionsResponse>;
      },
    });
  const { data: leadsData, isLoading: leadsLoading, isError: leadsError, refetch: refetchLeads } =
    useQuery<LeadsResponse>({
      queryKey: ['admin-leads'],
      queryFn: async () => {
        const res = await authFetch('/api/admin/leads');
        if (!res.ok) throw new Error('Failed to load leads');
        return res.json() as Promise<LeadsResponse>;
      },
    });

  const chatCount = sessionsData?.counts?.total ?? sessionsData?.sessions?.length ?? 0;
  const leadCount = leadsData?.counts?.total ?? leadsData?.leads?.length ?? 0;

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="inline-flex items-center rounded-lg border bg-muted/40 p-1 gap-1">
        {([
          { key: 'chats' as const, label: 'Chats', icon: MessageSquare, count: chatCount },
          { key: 'leads' as const, label: 'Leads', icon: User, count: leadCount },
        ]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              tab === t.key
                ? 'bg-brand-teal text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className="size-3.5" />
            {t.label}
            <span
              className={cn(
                'inline-flex min-w-5 justify-center rounded-full px-1.5 text-[10px] font-bold',
                tab === t.key ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
              )}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {tab === 'chats' ? (
        <ChatsTab
          data={sessionsData}
          isLoading={sessionsLoading}
          isError={sessionsError}
          onRetry={() => refetchSessions()}
        />
      ) : (
        <LeadsTab
          data={leadsData}
          isLoading={leadsLoading}
          isError={leadsError}
          onRetry={() => refetchLeads()}
        />
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Chats tab
// ────────────────────────────────────────────────────────────

function ChatsTab({ data, isLoading, isError, onRetry }: {
  data?: SessionsResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sessions = useMemo(
    () => [...(data?.sessions || [])].sort((a, b) => ts(b.updatedAt || b.createdAt) - ts(a.updatedAt || a.createdAt)),
    [data?.sessions],
  );
  const counts = data?.counts;

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <MessageSquare className="size-4 text-brand-teal" />
            Recorded visitor chats
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Every conversation from the public assistant, newest first. Click a chat for the full transcript.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Summary chips */}
          {!isLoading && !isError && (
            <div className="flex flex-wrap gap-2">
              <StatChip label="total chats" value={counts?.total ?? sessions.length} />
              <StatChip label="tenants" value={counts?.tenants ?? 0} />
              <StatChip label="PG owners" value={counts?.pgOwners ?? 0} />
              <StatChip label="job seekers" value={counts?.jobSeekers ?? 0} />
              <StatChip label="with contact" value={counts?.withContact ?? 0} />
            </div>
          )}

          {isLoading ? (
            <ListSkeleton rows={4} />
          ) : isError ? (
            <ErrorState message="Could not load visitor chats." onRetry={onRetry} />
          ) : sessions.length === 0 ? (
            <EmptyState title="No chats recorded yet." />
          ) : (
            <div className="max-h-96 overflow-y-auto hq-scroll space-y-2 pr-1">
              {sessions.map((s) => {
                const intent = intentBadge(s.intent);
                const status = sessionStatusBadge(s.status);
                const hasContact = Boolean(s.visitorEmail || s.visitorPhone);
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    className="w-full text-left flex items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-teal/10 text-brand-teal text-sm font-semibold">
                      {visitorName(s).charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-foreground truncate max-w-[180px]">
                          {visitorName(s)}
                        </span>
                        <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', intent.className)}>
                          {intent.label}
                        </Badge>
                        <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', status.className)}>
                          {status.label}
                        </Badge>
                        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground shrink-0">
                          <Clock className="size-3" />
                          {shortDate(s.updatedAt || s.createdAt) || 'recently'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {hasContact ? (
                          <>
                            {s.visitorEmail && (
                              <span className="inline-flex items-center gap-1 mr-2">
                                <Mail className="size-3" />{s.visitorEmail}
                              </span>
                            )}
                            {s.visitorPhone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="size-3" />{s.visitorPhone}
                              </span>
                            )}
                          </>
                        ) : (
                          'No contact captured yet'
                        )}
                      </p>
                      {s.lastMessage && (
                        <p className="mt-1 text-xs text-foreground/70 truncate">
                          &ldquo;{s.lastMessage}&rdquo;
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transcript sheet */}
      <ChatTranscriptSheet sessionId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}

// ────────────────────────────────────────────────────────────
// Transcript sheet
// ────────────────────────────────────────────────────────────

function ChatTranscriptSheet({ sessionId, onClose }: { sessionId: string | null; onClose: () => void }) {
  const { data, isLoading, isError, refetch } = useQuery<ChatDetailResponse>({
    queryKey: ['admin-public-chat', sessionId],
    queryFn: async () => {
      const res = await authFetch(`/api/admin/public-chats?id=${encodeURIComponent(sessionId as string)}`);
      if (!res.ok) throw new Error('Failed to load transcript');
      return res.json() as Promise<ChatDetailResponse>;
    },
    enabled: !!sessionId,
  });

  const session = data?.session;
  const lead = data?.lead || null;
  const messages = session?.messages || [];
  const detailEntries = parseDetails(lead?.details);

  return (
    <Sheet open={!!sessionId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="sm:max-w-md flex flex-col gap-0 overflow-hidden">
        <SheetHeader className="pb-3 border-b">
          <SheetTitle className="text-base flex items-center gap-2">
            <MessageSquare className="size-4 text-brand-teal" />
            {session ? visitorName(session) : 'Visitor chat'}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {session
              ? [
                  intentBadge(session.intent).label,
                  `${messages.length || session.messageCount || 0} messages`,
                  session.pageUrl ? `from ${session.pageUrl}` : null,
                ].filter(Boolean).join(' · ')
              : 'Full transcript of this visitor conversation'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto hq-scroll px-4 py-4 space-y-4">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={cn('flex', i % 2 === 0 ? 'justify-start' : 'justify-end')}>
                  <Skeleton className={cn('h-10 rounded-2xl', i % 2 === 0 ? 'w-2/3' : 'w-1/2')} />
                </div>
              ))}
            </div>
          ) : isError ? (
            <ErrorState message="Could not load the transcript." onRetry={() => refetch()} />
          ) : messages.length === 0 ? (
            <EmptyState title="No messages in this conversation." />
          ) : (
            <div className="space-y-3">
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div key={m.id} className={cn('flex flex-col', isUser ? 'items-end' : 'items-start')}>
                    <div
                      className={cn(
                        'max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words',
                        isUser
                          ? 'bg-brand-teal/10 border border-brand-teal/20 rounded-br-sm'
                          : 'bg-muted rounded-bl-sm',
                      )}
                    >
                      {m.content}
                    </div>
                    {m.createdAt && (
                      <span className="mt-1 text-[10px] text-muted-foreground">
                        {isUser ? 'Visitor' : 'Assistant'} · {shortDate(m.createdAt)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Captured details */}
          <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Captured details
            </p>
            {lead ? (
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{lead.name || 'Unnamed lead'}</p>
                {lead.email && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Mail className="size-3" />{lead.email}
                  </p>
                )}
                {lead.phone && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Phone className="size-3" />{lead.phone}
                  </p>
                )}
                {lead.city && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="size-3" />{lead.city}
                  </p>
                )}
                {lead.notes && (
                  <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                    <StickyNote className="size-3 mt-0.5 shrink-0" />{lead.notes}
                  </p>
                )}
                {detailEntries.length > 0 && (
                  <div className="pt-1.5 border-t space-y-0.5">
                    {detailEntries.map(([k, v]) => (
                      <p key={k} className="text-xs">
                        <span className="text-muted-foreground">{humanizeKey(k)}:</span>{' '}
                        <span className="text-foreground">{v}</span>
                      </p>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">
                  Status: {LEAD_STATUSES.find((s) => s.value === lead.status)?.label || lead.status || 'New'}
                </p>
              </div>
            ) : isLoading ? null : (
              <p className="text-xs text-muted-foreground">No details captured yet.</p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ────────────────────────────────────────────────────────────
// Leads tab
// ────────────────────────────────────────────────────────────

const LEAD_FILTERS = ['ALL', 'TENANT', 'PG_OWNER', 'JOB_SEEKER'] as const;

function LeadsTab({ data, isLoading, isError, onRetry }: {
  data?: LeadsResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  const [filter, setFilter] = useState<(typeof LEAD_FILTERS)[number]>('ALL');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await authFetch('/api/admin/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to update lead status');
      return body;
    },
    onSuccess: (_d, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-leads'] });
      queryClient.invalidateQueries({ queryKey: ['admin-public-chats'] });
      showToast(`Lead marked ${LEAD_STATUSES.find((s) => s.value === variables.status)?.label || variables.status}`);
    },
    onError: (err: Error) => showToast(err.message || 'Failed to update lead status'),
  });

  const leads = useMemo(
    () =>
      [...(data?.leads || [])]
        .filter((l) => filter === 'ALL' || l.type === filter)
        .sort((a, b) => ts(b.updatedAt || b.createdAt) - ts(a.updatedAt || a.createdAt)),
    [data?.leads, filter],
  );
  const counts = data?.counts;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <User className="size-4 text-brand-teal" />
          Captured leads
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Contact details the assistant collected during visitor chats. Update the pipeline status inline.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Summary chips + filters */}
        {!isLoading && !isError && (
          <>
            <div className="flex flex-wrap gap-2">
              <StatChip label="total leads" value={counts?.total ?? 0} />
              <StatChip label="tenants" value={counts?.tenants ?? 0} />
              <StatChip label="PG owners" value={counts?.pgOwners ?? 0} />
              <StatChip label="job seekers" value={counts?.jobSeekers ?? 0} />
              <StatChip label="new" value={counts?.newOnes ?? 0} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LEAD_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    filter === f
                      ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                  )}
                >
                  {f === 'ALL' ? 'All' : intentBadge(f).label}
                </button>
              ))}
            </div>
          </>
        )}

        {isLoading ? (
          <ListSkeleton rows={4} />
        ) : isError ? (
          <ErrorState message="Could not load leads." onRetry={onRetry} />
        ) : leads.length === 0 ? (
          <EmptyState title="No leads yet." />
        ) : (
          <div className="max-h-96 overflow-y-auto hq-scroll space-y-2 pr-1">
            {leads.map((l) => {
              const type = intentBadge(l.type);
              const entries = parseDetails(l.details);
              return (
                <div key={l.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-foreground truncate max-w-[180px]">
                        {l.name || 'Unnamed lead'}
                      </span>
                      <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', type.className)}>
                        {type.label}
                      </Badge>
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground shrink-0">
                        <Clock className="size-3" />
                        {shortDate(l.updatedAt || l.createdAt) || 'recently'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {l.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3" />{l.email}
                        </span>
                      )}
                      {l.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="size-3" />{l.phone}
                        </span>
                      )}
                      {l.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />{l.city}
                        </span>
                      )}
                    </p>
                    {l.notes && (
                      <button
                        type="button"
                        onClick={() => setExpanded((prev) => ({ ...prev, [l.id]: !prev[l.id] }))}
                        className="flex items-start gap-1.5 text-left text-xs text-muted-foreground max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40 rounded"
                        title={expanded[l.id] ? 'Click to collapse' : 'Click to expand'}
                      >
                        <StickyNote className="size-3 mt-0.5 shrink-0" />
                        <span className={expanded[l.id] ? '' : 'line-clamp-2'}>{l.notes}</span>
                        <ChevronDown className={cn('size-3 mt-0.5 shrink-0 transition-transform', expanded[l.id] && 'rotate-180')} />
                      </button>
                    )}
                    {entries.length > 0 && (
                      <p className="text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                        {entries.map(([k, v]) => (
                          <span key={k}>
                            {humanizeKey(k)}: <span className="text-foreground/80">{v}</span>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                  <Select
                    value={(l.status as string) || 'NEW'}
                    onValueChange={(status) =>
                      statusMutation.mutate({ id: l.id, status })
                    }
                    disabled={statusMutation.isPending}
                  >
                    <SelectTrigger size="sm" className="w-[120px] shrink-0 text-xs" aria-label="Lead status">
                      {statusMutation.isPending && statusMutation.variables?.id === l.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <SelectValue />
                      )}
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value} className="text-xs">
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
