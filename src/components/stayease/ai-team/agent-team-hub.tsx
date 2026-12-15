'use client';

/**
 * StayEg AI Team HQ — the founder's console for the 12-agent AI team.
 *
 * Panels:
 *  - Roster (left): every agent with role, tagline, online status
 *  - Chat (right): talk to any agent; replies in EN/HI/TE/KN; tool calls shown
 *  - Task Board: shared board the PM agent (Captain Aarya) manages
 *  - Telegram: connect a free bot so owners/tenants/founder reach the team 24/7
 *  - Free Tools: Nova's curated zero-cost AI tools catalog
 *
 * Zero cost: agents run on the built-in AI SDK; Telegram uses the free Bot API.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, Crown, BrainCircuit, ServerCog, LineChart, Sprout, ShieldCheck, SearchCheck,
  Headset, DoorOpen, GraduationCap, Telescope, Send, ListTodo, Radio, Wrench,
  Loader2, Trash2, CircleDot, MessageSquareText, ShieldAlert, Globe, Zap, CheckCircle2,
  XCircle, RefreshCw, Clock, ChevronRight, Rocket, Users2, KeyRound,
  Megaphone, Handshake, Users, CloudCog, PlugZap, FlaskConical, TrendingUp, PenTool,
  Compass, Volume2, VolumeX, Mic, Presentation, Phone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { authFetch } from '@/lib/api-client';
import { AGENTS, DEPT_ORDER, LANGUAGES, type AgentDef, type AgentDept } from '@/lib/ai-team/agents';
import { FREE_TOOLS, FREE_TOOL_CATEGORIES } from '@/lib/ai-team/free-tools';

// ────────────────────────────────────────────────────────────
// Types & helpers
// ────────────────────────────────────────────────────────────

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: string[];
}

interface TaskRow {
  id: string;
  title: string;
  details: string;
  assignee: string;
  priority: string;
  status: string;
  dueDate: string | null;
  createdBy: string;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Crown, BrainCircuit, ServerCog, LineChart, Sprout, ShieldCheck,
  SearchCheck, Headset, DoorOpen, GraduationCap, Telescope,
  Megaphone, Handshake, TrendingUp, PenTool, Compass, CloudCog, PlugZap, FlaskConical, Users,
};

const STATUS_CYCLE = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'];

const STATUS_BADGE: Record<string, string> = {
  TODO: 'bg-muted text-muted-foreground',
  IN_PROGRESS: 'bg-brand-teal/10 text-brand-teal',
  BLOCKED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  DONE: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
};

const PRIORITY_BADGE: Record<string, string> = {
  LOW: 'bg-muted text-muted-foreground',
  MEDIUM: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  HIGH: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  URGENT: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

const TEAM_IDS = AGENTS.map((a) => a.id);
const agentName = (id: string) => AGENTS.find((a) => a.id === id)?.name || id;

function initials(name: string) {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  try {
    const res = await authFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: null };
  }
}

// ────────────────────────────────────────────────────────────
// Voice (zero cost): free built-in TTS for agent replies + free browser
// speech recognition for the founder's voice input (Chrome/Edge).
// ────────────────────────────────────────────────────────────

type SRConstructor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getSpeechRecognition(): SRConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const SPEECH_LOCALES: Record<string, string> = { auto: 'en-IN', en: 'en-IN', hi: 'hi-IN', te: 'te-IN', kn: 'kn-IN' };

async function playTts(text: string, voice?: string): Promise<boolean> {
  const clean = text.replace(/[*_#`]/g, '').trim().slice(0, 1000);
  if (!clean) return false;
  try {
    const res = await authFetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, voice: voice || 'tongtong', speed: 1.0 }),
    });
    if (!res.ok) return false;
    const blob = await res.blob();
    const audio = new Audio(URL.createObjectURL(blob));
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

// ────────────────────────────────────────────────────────────
// Meeting room — several agents discuss an agenda live, then the PM
// agent (Captain Aarya) synthesizes decisions, action items and owners.
// ────────────────────────────────────────────────────────────

interface MeetingTurn { agentId: string; name: string; role: string; reply: string }
interface MeetingResult {
  success?: boolean;
  transcript?: MeetingTurn[];
  summary?: string;
  moderator?: { name: string } | null;
}

const MEETING_PRESETS: { label: string; ids: string[] }[] = [
  { label: 'Growth war room', ids: ['captain', 'marketing', 'seo', 'content'] },
  { label: 'Tech review', ids: ['captain', 'cto', 'backend', 'qa'] },
  { label: 'Owner growth', ids: ['sales', 'leadgen', 'onboarding', 'marketing'] },
  { label: 'Support standup', ids: ['captain', 'support', 'apisupport', 'bughunter'] },
];

function MeetingRoomDialog({ open, onOpenChange, language }: { open: boolean; onOpenChange: (v: boolean) => void; language: string }) {
  const [selected, setSelected] = useState<string[]>(() => {
    if (typeof window === 'undefined') return ['captain', 'marketing', 'backend'];
    try {
      const raw = window.sessionStorage.getItem('stayeg-ai-team-meeting-agents');
      return raw ? (JSON.parse(raw) as string[]) : ['captain', 'marketing', 'backend'];
    } catch { return ['captain', 'marketing', 'backend']; }
  });
  const [agenda, setAgenda] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<MeetingResult | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem('stayeg-ai-team-meeting-last');
      return raw ? (JSON.parse(raw) as MeetingResult) : null;
    } catch { return null; }
  });
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { window.sessionStorage.setItem('stayeg-ai-team-meeting-agents', JSON.stringify(selected)); } catch { /* ignore */ }
  }, [selected]);

  useEffect(() => {
    if (endRef.current) endRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [result, running]);

  const toggle = (id: string) => {
    setSelected((s) => {
      if (s.includes(id)) return s.filter((x) => x !== id);
      if (s.length >= 4) return s;
      return [...s, id];
    });
  };

  const run = async () => {
    if (selected.length < 2 || agenda.trim().length < 5 || running) return;
    setRunning(true);
    setError(null);
    setResult(null);
    const { ok, data } = await postJson('/api/ai-team/meeting', { participants: selected, agenda, language });
    setRunning(false);
    if (!ok || !data?.success) {
      setError(ok ? 'The meeting could not complete — try again.' : 'Could not reach the AI team. Check that the dev server is running.');
      return;
    }
    const res = data as unknown as MeetingResult;
    setResult(res);
    try { window.sessionStorage.setItem('stayeg-ai-team-meeting-last', JSON.stringify(res)); } catch { /* ignore */ }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Presentation className="size-5 text-brand-teal" /> Team Meeting Room
            <Badge variant="outline" className="text-xs">max 4 speakers + Captain moderates</Badge>
          </DialogTitle>
          <DialogDescription>
            Give an agenda — the agents discuss it live like a real meeting, then Captain Aarya summarizes decisions, action items and owners.
          </DialogDescription>
        </DialogHeader>

        {/* Presets */}
        <div className="flex flex-wrap gap-1.5">
          {MEETING_PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => setSelected(p.ids)}
              className="rounded-full border border-border px-3 py-1 text-xs hover:border-brand-teal/60 hover:bg-brand-teal/5 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Participant picker */}
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
          {AGENTS.map((a) => {
            const on = selected.includes(a.id);
            const full = !on && selected.length >= 4;
            return (
              <button
                key={a.id}
                onClick={() => toggle(a.id)}
                disabled={full}
                className={`rounded-full px-2.5 py-1 text-xs flex items-center gap-1.5 border transition-colors ${
                  on ? 'bg-brand-teal text-white border-brand-teal' : 'border-border hover:bg-muted'}`}
                title={full ? 'Maximum 4 speakers' : a.role}
              >
                <span className={`size-1.5 rounded-full ${on ? 'bg-white' : 'bg-green-500'}`} />
                {a.name.split(' ')[0]}
              </button>
            );
          })}
        </div>

        {/* Agenda */}
        <div className="flex gap-2">
          <Textarea
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            rows={2}
            placeholder="Meeting agenda — e.g. 'Plan how to get 50 new tenant bookings in Bangalore in 30 days with zero budget'"
            className="flex-1 resize-none text-sm"
            aria-label="Meeting agenda"
          />
          <Button
            className="bg-brand-teal hover:bg-brand-teal/90 text-white self-stretch"
            onClick={run}
            disabled={selected.length < 2 || agenda.trim().length < 5 || running}
          >
            {running ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}
            <span className="ml-1">Start</span>
          </Button>
        </div>

        {/* Transcript */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 max-h-[42vh]">
          {running && (
            <div className="rounded-xl border border-border bg-muted/40 p-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-brand-teal" /> Meeting in progress — {selected.length} agents speaking, then Captain Aarya summarizes...
            </div>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          {result?.transcript?.map((t) => {
            const ag = AGENTS.find((a) => a.id === t.agentId);
            return (
              <div key={t.agentId} className="flex gap-2.5">
                {ag && <AgentAvatar agent={ag} size="sm" />}
                <div className="flex-1 min-w-0 rounded-2xl bg-muted rounded-bl-md px-3.5 py-2.5">
                  <p className="text-xs font-semibold text-foreground">{t.name} <span className="font-normal text-muted-foreground">— {t.role}</span></p>
                  <p className="text-sm whitespace-pre-wrap break-words mt-1">{t.reply}</p>
                </div>
              </div>
            );
          })}
          {result?.summary && (
            <div className="flex gap-2.5">
              <div className="size-8 shrink-0 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center" aria-hidden>
                <Crown className="size-3.5 text-white" />
              </div>
              <div className="flex-1 min-w-0 rounded-2xl border border-amber-300/60 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 rounded-bl-md px-3.5 py-2.5">
                <p className="text-xs font-semibold text-foreground">{result.moderator?.name || 'Captain Aarya'} <span className="font-normal text-muted-foreground">— coordination summary</span></p>
                <p className="text-sm whitespace-pre-wrap break-words mt-1">{result.summary}</p>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────
// Agent avatar
// ────────────────────────────────────────────────────────────

function AgentAvatar({ agent, size = 'md' }: { agent: Pick<AgentDef, 'name' | 'color' | 'icon'>; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = ICONS[agent.icon] || Bot;
  const dim = size === 'lg' ? 'size-12' : size === 'sm' ? 'size-8' : 'size-10';
  const iconDim = size === 'lg' ? 'size-5' : size === 'sm' ? 'size-3.5' : 'size-4';
  return (
    <div className={`${dim} shrink-0 rounded-xl bg-gradient-to-br ${agent.color} flex items-center justify-center shadow-sm`} aria-hidden>
      <Icon className={`${iconDim} text-white`} />
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Task Board dialog
// ────────────────────────────────────────────────────────────

function TaskBoardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [assignee, setAssignee] = useState('captain');
  const [priority, setPriority] = useState('MEDIUM');
  const [dueDate, setDueDate] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['ai-team-tasks'],
    queryFn: async () => {
      const res = await authFetch('/api/ai-team/tasks');
      if (!res.ok) throw new Error('failed');
      const body = await res.json();
      return (body.tasks || []) as TaskRow[];
    },
    enabled: open,
    refetchInterval: 30000,
  });

  const createMut = useMutation({
    mutationFn: async () => {
      const { ok, data } = await postJson('/api/ai-team/tasks', { title, details, assignee, priority, dueDate: dueDate || undefined });
      if (!ok) throw new Error(String(data?.error || 'create failed'));
      return data;
    },
    onSuccess: () => {
      setTitle(''); setDetails(''); setDueDate('');
      queryClient.invalidateQueries({ queryKey: ['ai-team-tasks'] });
    },
  });

  const cycleMut = useMutation({
    mutationFn: async (t: TaskRow) => {
      const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(t.status) + 1) % STATUS_CYCLE.length];
      const res = await authFetch('/api/ai-team/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: t.id, status: next }),
      });
      if (!res.ok) throw new Error('update failed');
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ai-team-tasks'] }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/ai-team/tasks?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ai-team-tasks'] }),
  });

  const tasks = data || [];
  const openCount = tasks.filter((t) => t.status !== 'DONE').length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ListTodo className="size-5 text-brand-teal" /> AI Team Task Board
            <Badge variant="outline" className="text-xs">{openCount} open / {tasks.length} total</Badge>
          </DialogTitle>
          <DialogDescription>
            Captain Aarya keeps this board in sync — she reads and updates it while you chat with her.
          </DialogDescription>
        </DialogHeader>

        {/* Create form */}
        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input placeholder="Task title (what must get done)" value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger className="w-full sm:w-[190px]"><SelectValue placeholder="Assignee" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {AGENTS.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} — {a.role.split(' — ')[0]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="w-full sm:w-[150px]"><SelectValue placeholder="Priority" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="LOW">Low</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="HIGH">High</SelectItem>
                <SelectItem value="URGENT">Urgent</SelectItem>
              </SelectContent>
            </Select>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full sm:w-[150px]" />
            <Button
              className="flex-1 bg-brand-teal hover:bg-brand-teal/90 text-white"
              disabled={!title.trim() || createMut.isPending}
              onClick={() => createMut.mutate()}
            >
              {createMut.isPending ? <Loader2 className="size-4 animate-spin" /> : <ListTodo className="size-4" />} Add task
            </Button>
          </div>
          <Textarea placeholder="Details (optional — context, links, acceptance criteria)" value={details} onChange={(e) => setDetails(e.target.value)} rows={2} className="text-sm" />
          {createMut.isError && <p className="text-xs text-destructive">Could not create the task. Try again.</p>}
        </div>

        {/* Task list */}
        <div className="flex-1 min-h-0 overflow-y-auto max-h-[46vh] space-y-2 pr-1">
          {isLoading ? (
            <div className="space-y-2 py-4">{[1, 2, 3].map((i) => <div key={i} className="h-12 bg-muted rounded-lg animate-pulse" />)}</div>
          ) : tasks.length === 0 ? (
            <div className="py-10 text-center text-muted-foreground">
              <ListTodo className="size-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No tasks yet. Add one above, or ask Captain Aarya in chat: &quot;create a task ...&quot;</p>
            </div>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="rounded-xl border border-border p-3 flex items-start gap-3 hover:bg-muted/40 transition-colors">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className={`text-[10px] px-1.5 ${STATUS_BADGE[t.status]}`}>{t.status.replace('_', ' ')}</Badge>
                    <Badge className={`text-[10px] px-1.5 ${PRIORITY_BADGE[t.priority]}`}>{t.priority}</Badge>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users2 className="size-3" /> {agentName(t.assignee)}
                    </span>
                    {t.dueDate && t.dueDate !== 'none' && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="size-3" /> {t.dueDate}</span>
                    )}
                  </div>
                  <p className="text-sm font-medium mt-1 break-words">{t.title}</p>
                  {t.details && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2 break-words">{t.details}</p>}
                  <p className="text-[10px] text-muted-foreground/70 mt-1">created by {t.createdBy}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => cycleMut.mutate(t)} disabled={cycleMut.isPending}>
                    <RefreshCw className="size-3" /> advance
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950" onClick={() => deleteMut.mutate(t.id)} disabled={deleteMut.isPending}>
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────
// Telegram dialog
// ────────────────────────────────────────────────────────────

interface TelegramStatus {
  bridgeRunning?: boolean;
  configured?: boolean;
  botUsername?: string | null;
  chats?: number;
  lastError?: string | null;
  hint?: string;
}

function TelegramDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['ai-team-telegram'],
    queryFn: async () => {
      const res = await authFetch('/api/ai-team/telegram');
      if (!res.ok) throw new Error('failed');
      return (await res.json()) as TelegramStatus & { success: boolean };
    },
    enabled: open,
    refetchInterval: open ? 20000 : false,
  });

  const setTokenMut = useMutation({
    mutationFn: async () => {
      const { ok, data } = await postJson('/api/ai-team/telegram', { action: 'set-token', token: token.trim() });
      if (!ok) throw new Error(String(data?.error || 'failed'));
      return data;
    },
    onSuccess: (d) => {
      setToken('');
      setFeedback({ ok: true, msg: `Bot connected as @${String(d.botUsername || 'unknown')}. Send /start to your bot in Telegram to begin.` });
      queryClient.invalidateQueries({ queryKey: ['ai-team-telegram'] });
    },
    onError: (e) => setFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Could not save token' }),
  });

  const testMut = useMutation({
    mutationFn: async () => {
      const { ok, data } = await postJson('/api/ai-team/telegram', { action: 'send-test', chatId: chatId.trim(), text: 'StayEg AI Team bridge test — the connection works.' });
      if (!ok) throw new Error(String(data?.error || 'failed'));
      return data;
    },
    onSuccess: () => setFeedback({ ok: true, msg: 'Test message sent. Check Telegram.' }),
    onError: (e) => setFeedback({ ok: false, msg: e instanceof Error ? e.message : 'Test failed' }),
  });

  const connected = Boolean(data?.configured);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Radio className="size-5 text-brand-teal" /> Telegram Bridge
            {isLoading ? <Loader2 className="size-4 animate-spin text-muted-foreground" />
              : connected ? <Badge className="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 text-xs">Connected</Badge>
                : <Badge variant="outline" className="text-xs">Not connected</Badge>}
          </DialogTitle>
          <DialogDescription>
            Connect a free Telegram bot so the AI team talks with you, PG owners and tenants 24/7 — from anywhere.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm space-y-1">
          <p className="flex items-center gap-2"><CircleDot className="size-3.5 text-brand-teal" /> Bridge service: {data?.bridgeRunning ? 'running' : 'starting or stopped'}</p>
          <p className="flex items-center gap-2"><MessageSquareText className="size-3.5 text-brand-teal" /> Bot: {data?.botUsername ? `@${data.botUsername}` : 'not set'}</p>
          <p className="flex items-center gap-2"><Users2 className="size-3.5 text-brand-teal" /> Active chats: {data?.chats ?? 0}</p>
          {data?.lastError && <p className="flex items-center gap-2 text-red-600 dark:text-red-400"><ShieldAlert className="size-3.5" /> {data.lastError}</p>}
          {!connected && !isLoading && (
            <ol className="list-decimal ml-5 pt-2 space-y-1 text-xs text-muted-foreground">
              <li>Open Telegram and message <span className="font-semibold">@BotFather</span></li>
              <li>Send <code className="bg-muted px-1 rounded">/newbot</code>, pick a name (e.g. StayEg AI Team) and a username</li>
              <li>Copy the bot token (format 123456789:ABCdef...) and paste it below</li>
            </ol>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              placeholder="Paste bot token from @BotFather"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              type="password"
              autoComplete="off"
              className="flex-1"
            />
            <Button className="bg-brand-teal hover:bg-brand-teal/90 text-white" disabled={!token.trim() || setTokenMut.isPending} onClick={() => setTokenMut.mutate()}>
              {setTokenMut.isPending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Connect
            </Button>
          </div>

          <Separator />

          <p className="text-xs font-medium text-muted-foreground">Send a test message to your own chat (get your numeric chat id from any Telegram user-id bot):</p>
          <div className="flex gap-2">
            <Input placeholder="Your numeric chat id (e.g. 987654321)" value={chatId} onChange={(e) => setChatId(e.target.value)} className="flex-1" />
            <Button variant="outline" disabled={!chatId.trim() || testMut.isPending || !connected} onClick={() => testMut.mutate()}>
              {testMut.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Test
            </Button>
          </div>

          {feedback && (
            <p className={`text-xs ${feedback.ok ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{feedback.msg}</p>
          )}
        </div>

        <Separator />

        <div className="text-xs text-muted-foreground space-y-1">
          <p className="font-semibold text-foreground">What your team can do on Telegram</p>
          <p><code className="bg-muted px-1 rounded">/agents</code> meet the team &nbsp; <code className="bg-muted px-1 rounded">/agent support</code> switch agent &nbsp; <code className="bg-muted px-1 rounded">/lang te</code> language</p>
          <p><code className="bg-muted px-1 rounded">/tasks</code> task board &nbsp; <code className="bg-muted px-1 rounded">/task Fix login bug</code> add task &nbsp; <code className="bg-muted px-1 rounded">/status</code> health</p>
          <p>Or just type a message — it goes straight to the current agent (default: Kavya, support lead).</p>
        </div>

        <div className="flex justify-between items-center">
          <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────
// Free tools dialog
// ────────────────────────────────────────────────────────────

function FreeToolsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Telescope className="size-5 text-brand-teal" /> Free AI Tools Catalog
            <Badge variant="outline" className="text-xs">{FREE_TOOLS.length} tools, zero cost</Badge>
          </DialogTitle>
          <DialogDescription>
            Curated by Nova. Ask her in chat to find brand-new tools — she web-searches before recommending.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 min-h-0 overflow-y-auto max-h-[60vh] space-y-4 pr-1">
          {FREE_TOOL_CATEGORIES.map((cat) => (
            <div key={cat}>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">{cat}</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {FREE_TOOLS.filter((t) => t.category === cat).map((t) => (
                  <a
                    key={t.name}
                    href={t.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border border-border p-3 hover:border-brand-teal/50 hover:bg-muted/50 transition-colors block"
                  >
                    <p className="text-sm font-medium flex items-center gap-1.5">
                      {t.name} <ChevronRight className="size-3 text-muted-foreground" />
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.what}</p>
                    <p className="text-[11px] text-brand-teal mt-1">Free: {t.freeFor}</p>
                  </a>
                ))}
              </div>
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">Free tiers change often — verify current limits on each official site.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────
// Main hub
// ────────────────────────────────────────────────────────────

export default function AgentTeamHub() {
  // Sessions survive dev-server full reloads and accidental refreshes.
  const readSession = <T,>(key: string, fallback: T): T => {
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.sessionStorage.getItem('stayeg-ai-team-' + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  };

  const [activeId, setActiveId] = useState<string>(() => readSession('agent', 'captain'));
  const [language, setLanguage] = useState<string>(() => readSession('lang', 'auto'));
  const [chats, setChats] = useState<Record<string, ChatMsg[]>>(() => readSession('chats', {} as Record<string, ChatMsg[]>));
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [voiceOn, setVoiceOn] = useState<boolean>(() => readSession('voice', false));
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<ReturnType<SRConstructor> | null>(null);
  const micSupported = useMemo(() => getSpeechRecognition() !== null, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem('stayeg-ai-team-agent', JSON.stringify(activeId));
      window.sessionStorage.setItem('stayeg-ai-team-lang', JSON.stringify(language));
      window.sessionStorage.setItem('stayeg-ai-team-chats', JSON.stringify(chats));
      window.sessionStorage.setItem('stayeg-ai-team-voice', JSON.stringify(voiceOn));
    } catch { /* storage full or unavailable — non-critical */ }
  }, [activeId, language, chats, voiceOn]);

  const agent = useMemo(() => AGENTS.find((a) => a.id === activeId) || AGENTS[0], [activeId]);
  const msgs = chats[activeId] || [];

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs, sending, activeId]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError(null);
    setInput('');
    const history = [...(chats[activeId] || []), { role: 'user' as const, content: trimmed }];
    setChats((c) => ({ ...c, [activeId]: history }));
    setSending(true);
    try {
      const { ok, data } = await postJson('/api/ai-team/chat', {
        agentId: activeId,
        messages: history.slice(-16),
        language,
        channel: 'web',
      });
      const reply = ok && data?.success ? String(data.reply || '') : '';
      const toolCalls = Array.isArray(data?.toolCalls) ? (data.toolCalls as string[]) : undefined;
      if (!reply) {
        setError(ok ? 'The agent could not reply right now. Try again.' : 'Could not reach the AI team. Check that the dev server is running.');
      }
      setChats((c) => ({
        ...c,
        [activeId]: [...(c[activeId] || []),
          ...(reply ? [{ role: 'assistant' as const, content: reply, toolCalls }] : []),
        ],
      }));
      if (reply && voiceOn) void playTts(reply, agent.voice);
    } catch {
      setError('Network error — the agent is unreachable.');
    } finally {
      setSending(false);
    }
  }, [activeId, chats, language, sending, voiceOn, agent.voice]);

  const grouped = useMemo(() => {
    const map = new Map<AgentDept, AgentDef[]>();
    for (const dept of DEPT_ORDER) map.set(dept, AGENTS.filter((a) => a.dept === dept));
    return map;
  }, []);

  const toggleMic = useCallback(() => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new SR();
      rec.lang = SPEECH_LOCALES[language] || 'en-IN';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const said = String(e.results?.[0]?.[0]?.transcript || '').trim();
        if (said) setInput((prev) => (prev ? `${prev} ${said}` : said));
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [language, listening]);

  const rosterRow = (a: AgentDef, sub: boolean) => {
    const isActive = a.id === activeId;
    const hasChat = (chats[a.id]?.length || 0) > 0;
    return (
      <button
        key={a.id}
        onClick={() => { setActiveId(a.id); setError(null); }}
        aria-current={isActive ? 'true' : undefined}
        className={`w-full text-left flex items-start gap-2.5 rounded-xl p-2.5 transition-colors ${sub ? 'pl-5' : ''} ${isActive ? 'bg-brand-teal/10' : 'hover:bg-muted'}`}
      >
        <AgentAvatar agent={a} size="sm" />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium flex items-center gap-1.5 ${isActive ? 'text-brand-teal' : 'text-foreground'}`}>
            {sub && <span className="text-muted-foreground" title="Reports to senior">↳</span>}
            <span className="truncate">{a.name}</span>
            <span className="size-1.5 rounded-full bg-green-500 shrink-0" title="Online 24/7" />
            {hasChat && !isActive && <span className="size-1.5 rounded-full bg-brand-teal shrink-0" title="Has conversation" />}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">{sub ? `${a.role} · reports to ${agentName(a.parent || '')}` : a.role}</p>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Bot className="size-6 text-brand-teal" /> AI Agent Team HQ
            <Badge className="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 text-xs"><span className="size-1.5 rounded-full bg-green-500 mr-1 inline-block" />{AGENTS.length} agents online 24/7</Badge>
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Your always-on startup crew — English, Hindi, Telugu, Kannada. Zero cost, built-in AI.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="bg-brand-teal hover:bg-brand-teal/90 text-white" onClick={() => setMeetingOpen(true)}><Presentation className="size-4" /> Meeting Room</Button>
          <Button variant="outline" size="sm" onClick={() => setTasksOpen(true)}><ListTodo className="size-4" /> Task Board</Button>
          <Button variant="outline" size="sm" onClick={() => setTelegramOpen(true)}><Radio className="size-4" /> Telegram</Button>
          <Button variant="outline" size="sm" onClick={() => setToolsOpen(true)}><Wrench className="size-4" /> Free Tools</Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[300px_1fr] gap-4">
        {/* Roster */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2 px-4">
            <CardTitle className="text-sm flex items-center gap-2"><Rocket className="size-4 text-brand-teal" /> The Team</CardTitle>
          </CardHeader>
          <CardContent className="p-0 pb-2">
            <div className="max-h-[420px] lg:max-h-[560px] overflow-y-auto px-2">
              {[...grouped.entries()].map(([dept, agents]) => {
                const leads = agents.filter((a) => !a.parent);
                const subs = agents.filter((a) => a.parent);
                return (
                <div key={dept}>
                  <p className="px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">{dept}</p>
                  {leads.map((a) => (
                    <div key={a.id}>
                      {rosterRow(a, false)}
                      {subs.filter((s) => s.parent === a.id).map((s) => rosterRow(s, true))}
                    </div>
                  ))}
                  {subs.filter((s) => !leads.some((l) => l.id === s.parent)).map((s) => rosterRow(s, true))}
                </div>
                );
              })}
            </div>
            <Separator className="my-2" />
            <p className="px-4 py-1 text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Zap className="size-3 text-brand-teal" /> Every agent speaks English, Hindi, Telugu and Kannada.
            </p>
          </CardContent>
        </Card>

        {/* Chat panel */}
        <Card className="flex flex-col overflow-hidden">
          <CardHeader className="pb-3 px-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AgentAvatar agent={agent} size="lg" />
                <div className="min-w-0">
                  <CardTitle className="text-base flex items-center gap-2">{agent.name} <span className="text-xs font-normal text-green-600 dark:text-green-400 flex items-center gap-1"><CircleDot className="size-3" /> on duty</span></CardTitle>
                  <p className="text-xs text-muted-foreground truncate">{agent.role} — {agent.tagline}</p>
                </div>
              </div>
              <Select value={language} onValueChange={setLanguage}>
                <SelectTrigger className="w-[130px] h-9" aria-label="Reply language"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label} ({l.native})</SelectItem>)}
                </SelectContent>
              </Select>
              <Button
                variant={voiceOn ? 'default' : 'outline'}
                size="sm"
                className={`h-9 ${voiceOn ? 'bg-brand-teal hover:bg-brand-teal/90 text-white' : ''}`}
                onClick={() => setVoiceOn((v) => !v)}
                title={voiceOn ? 'Voice replies ON — agent speaks every answer' : 'Voice replies OFF — click to hear agents speak'}
                aria-label="Toggle voice replies"
                aria-pressed={voiceOn}
              >
                {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {agent.tools.length > 0
                ? agent.tools.map((t) => <Badge key={t} variant="outline" className="text-[10px]">{t.replace('_', ' ')}</Badge>)
                : <Badge variant="outline" className="text-[10px]">direct expert — no tools needed</Badge>}
            </div>
          </CardHeader>

          <CardContent className="px-4 pb-4 pt-0 flex-1 flex flex-col min-h-0">
            {/* Selected agent responsibilities (compact, once) */}
            {msgs.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-xl bg-muted/50 p-3">
                  <p className="text-xs font-semibold text-foreground mb-1">What {agent.name.split(' ')[0]} handles</p>
                  <ul className="space-y-1">
                    {agent.responsibilities.map((r) => (
                      <li key={r} className="text-xs text-muted-foreground flex gap-1.5"><CheckCircle2 className="size-3 text-brand-teal mt-0.5 shrink-0" />{r}</li>
                    ))}
                  </ul>
                  {agent.parent && <p className="text-[11px] text-muted-foreground mt-2">↳ Reports to {agentName(agent.parent)} — one of the supporting sub-agents.</p>}
                  {agent.experience && <p className="text-[11px] text-brand-teal mt-1 font-medium">{agent.experience}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {agent.quickPrompts.map((q) => (
                    <button
                      key={q.label}
                      onClick={() => send(q.prompt)}
                      className="rounded-full border border-border px-3 py-1.5 text-xs hover:border-brand-teal/60 hover:bg-brand-teal/5 transition-colors text-left"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 min-h-[260px] overflow-y-auto space-y-3 pr-1 mt-1">
              <AnimatePresence initial={false}>
                {msgs.map((m, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {m.role === 'assistant' && <AgentAvatar agent={agent} size="sm" />}
                    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words ${m.role === 'user' ? 'bg-brand-teal text-white rounded-br-md' : 'bg-muted rounded-bl-md'}`}>
                      {m.content}
                      {m.toolCalls && m.toolCalls.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {m.toolCalls.map((t, ti) => (
                            <Badge key={ti} variant="outline" className="text-[9px] bg-background/60">{t.replace('_', ' ')}</Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {sending && (
                <div className="flex gap-2.5 items-center">
                  <AgentAvatar agent={agent} size="sm" />
                  <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1.5">
                    {[0, 1, 2].map((d) => (
                      <motion.span
                        key={d}
                        className="size-1.5 rounded-full bg-brand-teal"
                        animate={{ opacity: [0.25, 1, 0.25] }}
                        transition={{ duration: 1, repeat: Infinity, delay: d * 0.2 }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {error && <p className="text-xs text-destructive mt-2">{error}</p>}

            {/* Composer */}
            <div className="flex gap-2 pt-3">
              {micSupported && (
                <Button
                  variant={listening ? 'default' : 'outline'}
                  size="sm"
                  className={`h-10 self-end shrink-0 ${listening ? 'bg-red-600 hover:bg-red-700 text-white' : ''}`}
                  onClick={toggleMic}
                  title={listening ? 'Listening — click to stop' : 'Speak your message (free browser speech recognition)'}
                  aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                >
                  <Mic className={`size-4 ${listening ? 'animate-pulse' : ''}`} />
                </Button>
              )}
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={`Message ${agent.name}... (Enter to send, Shift+Enter for a new line)`}
                rows={2}
                className="flex-1 resize-none text-sm"
                aria-label={`Message to ${agent.name}`}
              />
              <Button
                className="bg-brand-teal hover:bg-brand-teal/90 text-white self-end"
                onClick={() => send(input)}
                disabled={!input.trim() || sending}
                aria-label="Send message"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                <span className="hidden sm:inline ml-1">Send</span>
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground pt-1.5 flex items-center gap-1">
              <Globe className="size-3" /> Agents use live platform data and free web search — they never invent numbers.
            </p>
          </CardContent>
        </Card>
      </div>

      <TaskBoardDialog open={tasksOpen} onOpenChange={setTasksOpen} />
      <TelegramDialog open={telegramOpen} onOpenChange={setTelegramOpen} />
      <FreeToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
      <MeetingRoomDialog open={meetingOpen} onOpenChange={setMeetingOpen} language={language} />
    </div>
  );
}
