'use client';

/**
 * Workplace — the ACTION view of the AI team.
 *
 * Founder's orders implemented here:
 *   1. ONE ACTION WINDOW: everything the agents actually do streams live in a
 *      single window — commands, tools they really ran (from the chat API's
 *      toolCalls), replies. You SEE how the team works, step by step, and you
 *      can discuss right under the feed.
 *   2. PROJECT WINDOWS: click any project and it opens as a window with its
 *      tasks and its own command bar — you command agents INSIDE that
 *      project and the work streams into the Action Window.
 *   3. FLEXIBLE + CUSTOMISABLE PANELS: Projects, Who is Working, Pending,
 *      Reports, Clients — switch any panel on/off ("Customise" popover) and
 *      build the workplace you want. Your layout is remembered.
 *
 * All data is REAL: projects/tasks from the StayEg OS board (Prisma),
 * clients from live PG listings (Supabase) — never invented.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FolderKanban, Activity, ListTodo, BarChart3, Users, Wrench, Send, Loader2,
  Settings2, Trash2, MessageSquare, User, Clock, Zap, PanelLeftClose, Radio,
  ChevronRight, Command as CommandIcon,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { AGENTS, type AgentDef } from '@/lib/ai-team/agents';
import { authFetch } from '@/lib/api-client';
import { useAgentActivity, toolActionText } from '@/store/use-agent-activity-store';

// ────────────────────────────────────────────────────────────
// Types + helpers
// ────────────────────────────────────────────────────────────

interface ProjectTask {
  id: string;
  title: string;
  status: string;
  assignee: string | null;
  priority: string;
}

interface ProjectRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  progress: number;
  leadAgent: string | null;
  dueDate: string | null;
  openTasks: number;
  doneTasks: number;
  totalTasks: number;
  tasks: ProjectTask[];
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

interface PgRow {
  id: string;
  name: string;
  status: string;
  city?: string;
  owner?: { id: string; name: string; phone?: string } | null;
}

function agentName(id: string | null | undefined): string {
  if (!id) return 'Unassigned';
  return AGENTS.find((a) => a.id === id)?.name || id;
}

function agentColor(id: string): string {
  return AGENTS.find((a) => a.id === id)?.color || 'from-slate-500 to-slate-700';
}

function timeStr(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const STATUS_BADGE: Record<string, string> = {
  TODO: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  IN_PROGRESS: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  BLOCKED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  DONE: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  PLANNING: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  ACTIVE: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  ON_HOLD: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  COMPLETED: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  CANCELLED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  APPROVED: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  REJECTED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

const PRIORITY_BADGE: Record<string, string> = {
  LOW: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  MEDIUM: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  HIGH: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  URGENT: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

// ────────────────────────────────────────────────────────────
// Panel registry (founder can customise which ones show)
// ────────────────────────────────────────────────────────────

const PANELS = [
  { id: 'projects', label: 'Projects', icon: FolderKanban, hint: 'Project windows — open one and command inside it' },
  { id: 'working', label: 'Who is Working', icon: Activity, hint: 'Live status of the agents right now' },
  { id: 'pending', label: 'Pending Tasks', icon: ListTodo, hint: 'Open work across the whole team' },
  { id: 'reports', label: 'Reports', icon: BarChart3, hint: 'One-click reports from the right agent' },
  { id: 'clients', label: 'Clients', icon: Users, hint: 'PG owners from the live listings' },
] as const;

type PanelId = (typeof PANELS)[number]['id'];

const PANELS_KEY = 'stayeg-workplace-panels';

function readPanelPrefs(): Record<PanelId, boolean> {
  const allOn = { projects: true, working: true, pending: true, reports: true, clients: true };
  if (typeof window === 'undefined') return allOn;
  try {
    const raw = window.localStorage.getItem(PANELS_KEY);
    return raw ? { ...allOn, ...(JSON.parse(raw) as Partial<Record<PanelId, boolean>>) } : allOn;
  } catch {
    return allOn;
  }
}

// ────────────────────────────────────────────────────────────
// Action Window — the live "agents at work" feed
// ────────────────────────────────────────────────────────────

function ActionWindow({
  onCommand,
  onOpenTalk,
}: {
  onCommand: (text: string, agentId: string) => void;
  onOpenTalk: () => void;
}) {
  const actions = useAgentActivity((s) => s.actions);
  const working = useAgentActivity((s) => s.working);
  const clear = useAgentActivity((s) => s.clear);
  const [discussAgent, setDiscussAgent] = useState('nitya');
  const [discussText, setDiscussText] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [actions.length]);

  const workingEntries = Object.entries(working);
  const send = () => {
    const t = discussText.trim();
    if (!t) return;
    onCommand(t, discussAgent);
    setDiscussText('');
  };

  return (
    <Card className="overflow-hidden border-brand-teal/40">
      <CardHeader className="pb-2 px-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-sm flex items-center gap-2">
            <Radio className="size-4 text-brand-teal animate-pulse" /> Action Window
            <span className="text-[11px] font-normal text-muted-foreground">— see the team work live</span>
            {workingEntries.length > 0 && (
              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px]">
                <Loader2 className="size-2.5 animate-spin mr-1" /> {workingEntries.length} working
              </Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onOpenTalk} title="Open Talking Mode with the selected agent">
              <Wrench className="size-3" /> Talk
            </Button>
            <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={clear} title="Clear the feed">
              <Trash2 className="size-3" /> Clear
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0 space-y-2">
        {/* Live feed */}
        <div ref={feedRef} className="h-[260px] overflow-y-auto rounded-xl border border-border bg-muted/30 p-2.5 space-y-1.5">
          {actions.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground gap-1.5 py-6">
              <CommandIcon className="size-8 opacity-40" />
              <p className="text-sm font-medium text-foreground">Give a command — watch the work happen here.</p>
              <p className="text-xs">Every tool an agent really runs shows up as a step. Nothing invented.</p>
            </div>
          )}
          <AnimatePresence initial={false}>
            {actions.map((a) => (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className="flex items-start gap-2 text-sm"
              >
                <span className="text-[10px] text-muted-foreground/70 pt-1 w-[34px] shrink-0 tabular-nums">{timeStr(a.ts)}</span>
                {a.kind === 'command' && (
                  <>
                    <span className="mt-0.5 shrink-0 size-5 rounded-full bg-brand-teal/15 flex items-center justify-center"><User className="size-3 text-brand-teal" /></span>
                    <p className="min-w-0"><span className="font-medium">You →</span> <span className="text-muted-foreground break-words">{a.text}</span></p>
                  </>
                )}
                {a.kind === 'working' && (
                  <>
                    <Loader2 className="size-3.5 mt-1 shrink-0 animate-spin text-amber-500" />
                    <p className="min-w-0 text-muted-foreground"><span className={`font-medium bg-gradient-to-r bg-clip-text text-transparent ${agentColor(a.agentId)}`}>{a.agentName}</span> is working…</p>
                  </>
                )}
                {a.kind === 'tool' && (
                  <>
                    <span className="mt-0.5 shrink-0 size-5 rounded-full bg-muted flex items-center justify-center"><Wrench className="size-3 text-muted-foreground" /></span>
                    <p className="min-w-0"><span className="font-medium">{a.agentName}</span> <span className="text-muted-foreground break-words">{a.text}</span></p>
                  </>
                )}
                {a.kind === 'reply' && (
                  <>
                    <MessageSquare className="size-3.5 mt-1 shrink-0 text-brand-teal" />
                    <p className="min-w-0 text-muted-foreground break-words"><span className="font-medium text-foreground">{a.agentName} replied:</span> {a.text}</p>
                  </>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Discuss bar — talk about the work with any agent */}
        <div className="flex gap-2">
          <Select value={discussAgent} onValueChange={setDiscussAgent}>
            <SelectTrigger className="w-[160px] h-10 shrink-0" aria-label="Agent to command">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {AGENTS.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={discussText}
            onChange={(e) => setDiscussText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
            placeholder={`Command ${agentName(discussAgent)} or discuss the work…`}
            className="flex-1 h-10"
            aria-label="Command or discussion"
            disabled={working[discussAgent] !== undefined}
          />
          <Button
            className="bg-brand-teal hover:bg-brand-teal/90 text-white h-10 shrink-0"
            onClick={send}
            disabled={!discussText.trim() || working[discussAgent] !== undefined}
            aria-label="Send command"
          >
            <Send className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ────────────────────────────────────────────────────────────
// Project Window — open a project, command agents inside it
// ────────────────────────────────────────────────────────────

function ProjectWindow({
  project,
  onClose,
  onCommand,
}: {
  project: ProjectRow | null;
  onClose: () => void;
  onCommand: (text: string, agentId: string) => void;
}) {
  const [cmdAgent, setCmdAgent] = useState('nitya');
  const [cmdText, setCmdText] = useState('');

  // While the window is open, keep the project LIVE: tasks created by agents
  // (via the command bar) appear here within seconds.
  const { data: freshProjects } = useQuery({
    queryKey: ['workplace-projects'],
    queryFn: async () => {
      const res = await authFetch('/api/ai-team/projects');
      if (!res.ok) throw new Error('failed');
      const body = await res.json();
      return (body.projects || []) as ProjectRow[];
    },
    enabled: project !== null,
    refetchInterval: 8000,
  });
  const fresh = project ? (freshProjects?.find((p) => p.id === project.id) || project) : null;

  const send = () => {
    const t = cmdText.trim();
    if (!t || !fresh) return;
    onCommand(`${t} — do this inside the project "${fresh.name}".`, cmdAgent);
    setCmdText('');
  };

  return (
    <Dialog open={project !== null} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        {fresh && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 flex-wrap">
                <FolderKanban className="size-5 text-brand-teal" /> {fresh.name}
                <Badge className={`text-[10px] ${STATUS_BADGE[fresh.status] || ''}`}>{fresh.status.replace('_', ' ')}</Badge>
                <Badge className={`text-[10px] ${PRIORITY_BADGE[fresh.priority] || ''}`}>{fresh.priority}</Badge>
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="flex items-center gap-1"><Zap className="size-3" /> lead: {agentName(fresh.leadAgent)}</span>
                <span className="flex items-center gap-1"><ListTodo className="size-3" /> {fresh.openTasks} open · {fresh.doneTasks} done</span>
                {fresh.dueDate && <span className="flex items-center gap-1"><Clock className="size-3" /> due {fresh.dueDate}</span>}
              </DialogDescription>
            </DialogHeader>

            {fresh.description && (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words -mt-1">{fresh.description}</p>
            )}

            <div className="flex items-center gap-2">
              <Progress value={fresh.progress} className="flex-1 h-2" aria-label={`Project progress ${fresh.progress}%`} />
              <span className="text-xs font-medium tabular-nums">{fresh.progress}%</span>
            </div>

            {/* Tasks */}
            <div className="flex-1 min-h-0 overflow-y-auto max-h-[32vh] space-y-1.5 pr-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide pt-1">Tasks in this project</p>
              {fresh.tasks.length === 0 && (
                <p className="text-sm text-muted-foreground py-3">No tasks yet — command the team below and they will create them here.</p>
              )}
              {fresh.tasks.map((t) => (
                <div key={t.id} className="rounded-lg border border-border px-2.5 py-1.5 flex items-center gap-2 text-sm">
                  <Badge className={`text-[9px] px-1.5 shrink-0 ${STATUS_BADGE[t.status] || ''}`}>{t.status.replace('_', ' ')}</Badge>
                  <span className="min-w-0 flex-1 break-words">{t.title}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">{agentName(t.assignee)}</span>
                </div>
              ))}
            </div>

            {/* Command bar INSIDE the project window */}
            <div className="rounded-xl bg-brand-teal/5 border border-brand-teal/30 p-2.5 space-y-2">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <CommandIcon className="size-3.5 text-brand-teal" /> Command the team inside this project
                <span className="text-[10px] font-normal text-muted-foreground">— work streams to the Action Window</span>
              </p>
              <div className="flex gap-2">
                <Select value={cmdAgent} onValueChange={setCmdAgent}>
                  <SelectTrigger className="w-[150px] h-10 shrink-0" aria-label="Agent to command in project">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {AGENTS.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={cmdText}
                  onChange={(e) => setCmdText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }}
                  placeholder={`e.g. "break the next milestone into tasks and start"`}
                  className="flex-1 h-10"
                  aria-label="Project command"
                />
                <Button
                  className="bg-brand-teal hover:bg-brand-teal/90 text-white h-10 shrink-0"
                  onClick={send}
                  disabled={!cmdText.trim()}
                  aria-label="Send project command"
                >
                  <Send className="size-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────
// Panels
// ────────────────────────────────────────────────────────────

function ProjectsPanel({ onOpenProject }: { onOpenProject: (p: ProjectRow) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['workplace-projects'],
    queryFn: async () => {
      const res = await authFetch('/api/ai-team/projects');
      if (!res.ok) throw new Error('failed');
      const body = await res.json();
      return (body.projects || []) as ProjectRow[];
    },
    refetchInterval: 45000,
  });
  const projects = (data || []).slice(0, 12);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 px-4">
        <CardTitle className="text-sm flex items-center gap-2"><FolderKanban className="size-4 text-brand-teal" /> Projects <Badge variant="outline" className="text-[10px]">{projects.length}</Badge></CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0">
        {isLoading ? (
          <div className="space-y-2 py-2">{[1, 2, 3].map((i) => <div key={i} className="h-14 bg-muted rounded-lg animate-pulse" />)}</div>
        ) : projects.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No projects yet. Command Nitya in the Action Window — &quot;create a project …&quot;</p>
        ) : (
          <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => onOpenProject(p)}
                className="w-full text-left rounded-xl border border-border p-2.5 hover:border-brand-teal/50 hover:bg-brand-teal/5 transition-colors"
                title="Open the project window"
              >
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm font-medium truncate">{p.name}</span>
                  <Badge className={`text-[9px] shrink-0 ${STATUS_BADGE[p.status] || ''}`}>{p.status.replace('_', ' ')}</Badge>
                  <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <Progress value={p.progress} className="flex-1 h-1.5" aria-label={`${p.name} progress`} />
                  <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">{p.progress}%</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">{p.openTasks} open</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">lead: {agentName(p.leadAgent)}</p>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function WorkingPanel() {
  const working = useAgentActivity((s) => s.working);
  const actions = useAgentActivity((s) => s.actions);

  // Last activity per agent (latest entry mentioning them).
  const lastByAgent = useMemo(() => {
    const map = new Map<string, { ts: number; text: string }>();
    for (const a of actions) {
      map.set(a.agentId, { ts: a.ts, text: a.kind === 'reply' ? 'replied' : a.text });
    }
    return map;
  }, [actions]);

  const recent = [...lastByAgent.entries()].slice(-8).reverse();
  const workingIds = Object.keys(working);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 px-4">
        <CardTitle className="text-sm flex items-center gap-2">
          <Activity className="size-4 text-brand-teal" /> Who is Working
          {workingIds.length > 0 && <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px]">{workingIds.length} busy</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0 space-y-1.5">
        {workingIds.length === 0 && recent.length === 0 && (
          <p className="text-sm text-muted-foreground py-6 text-center">Nobody has worked yet in this session. Give the first command above.</p>
        )}
        {workingIds.map((id) => (
          <div key={id} className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 px-2.5 py-2">
            <Loader2 className="size-4 animate-spin text-amber-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium">{working[id]}</p>
              <p className="text-[11px] text-muted-foreground">working right now…</p>
            </div>
          </div>
        ))}
        {recent.filter(([id]) => !working[id]).map(([id, v]) => (
          <div key={id} className="flex items-center gap-2 rounded-xl border border-border px-2.5 py-2">
            <span className={`size-7 rounded-full bg-gradient-to-br ${agentColor(id)} shrink-0`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{agentName(id)}</p>
              <p className="text-[11px] text-muted-foreground truncate">last: {v.text}</p>
            </div>
            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">{timeStr(v.ts)}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function PendingPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['workplace-tasks'],
    queryFn: async () => {
      const res = await authFetch('/api/ai-team/tasks');
      if (!res.ok) throw new Error('failed');
      const body = await res.json();
      return (body.tasks || []) as TaskRow[];
    },
    refetchInterval: 45000,
  });
  const open = (data || []).filter((t) => t.status !== 'DONE').slice(0, 10);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 px-4">
        <CardTitle className="text-sm flex items-center gap-2"><ListTodo className="size-4 text-brand-teal" /> Pending <Badge variant="outline" className="text-[10px]">{open.length}</Badge></CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0">
        {isLoading ? (
          <div className="space-y-2 py-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />)}</div>
        ) : open.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Nothing pending — the board is clean.</p>
        ) : (
          <div className="max-h-[300px] overflow-y-auto space-y-1.5 pr-1">
            {open.map((t) => (
              <div key={t.id} className="rounded-lg border border-border px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge className={`text-[9px] px-1.5 ${STATUS_BADGE[t.status] || ''}`}>{t.status.replace('_', ' ')}</Badge>
                  <Badge className={`text-[9px] px-1.5 ${PRIORITY_BADGE[t.priority] || ''}`}>{t.priority}</Badge>
                  <span className="text-[11px] text-muted-foreground">{agentName(t.assignee)}</span>
                  {t.dueDate && t.dueDate !== 'none' && <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Clock className="size-2.5" /> {t.dueDate}</span>}
                </div>
                <p className="text-sm mt-0.5 break-words">{t.title}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReportsPanel({ onCommand }: { onCommand: (text: string, agentId: string) => void }) {
  const reports: { label: string; prompt: string; agentId: string }[] = [
    { label: 'Team standup', prompt: 'Run a quick standup right now: what each agent is doing, what is blocked, and what I should worry about today.', agentId: 'captain' },
    { label: 'Company report', prompt: 'Give me a short company report: projects status, open tasks, and platform numbers from real data.', agentId: 'nitya' },
    { label: 'System health', prompt: 'Check system health and platform stats now and tell me if anything needs attention.', agentId: 'cto' },
    { label: 'Pending work', prompt: 'Report all pending tasks from the board, grouped by agent, with the most urgent first.', agentId: 'captain' },
    { label: 'Client report', prompt: 'Using real platform data, report how the PG listings and owners are doing right now.', agentId: 'nitya' },
  ];
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 px-4">
        <CardTitle className="text-sm flex items-center gap-2"><BarChart3 className="size-4 text-brand-teal" /> Reports</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {reports.map((r) => (
            <Button
              key={r.label}
              variant="outline"
              size="sm"
              className="justify-start h-10 text-xs"
              onClick={() => onCommand(r.prompt, r.agentId)}
              title={`Ask ${agentName(r.agentId)} — the report appears in the Action Window`}
            >
              <BarChart3 className="size-3.5 text-brand-teal" /> {r.label}
              <span className="ml-auto text-[10px] text-muted-foreground hidden sm:inline">{agentName(r.agentId).split(' ')[0]}</span>
            </Button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">Reports run with real tools — the answer streams into the Action Window above.</p>
      </CardContent>
    </Card>
  );
}

function ClientsPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['workplace-clients'],
    queryFn: async () => {
      const res = await authFetch('/api/pgs?scope=admin');
      if (!res.ok) throw new Error('failed');
      const body = await res.json();
      // /api/pgs returns a bare array (not an envelope).
      return (Array.isArray(body) ? body : (body.pgs || body.data || [])) as PgRow[];
    },
    refetchInterval: 60000,
  });

  // Group real listings by owner — clients = PG owners with their PG count.
  const clients = useMemo(() => {
    const map = new Map<string, { name: string; phone?: string; pgs: number; live: number }>();
    for (const pg of data || []) {
      const oid = pg.owner?.id || 'unknown';
      const cur = map.get(oid) || { name: pg.owner?.name || 'Unknown owner', phone: pg.owner?.phone, pgs: 0, live: 0 };
      cur.pgs += 1;
      if (pg.status !== 'REJECTED') cur.live += 1;
      map.set(oid, cur);
    }
    return [...map.entries()].sort((a, b) => b[1].pgs - a[1].pgs).slice(0, 10);
  }, [data]);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2 px-4">
        <CardTitle className="text-sm flex items-center gap-2"><Users className="size-4 text-brand-teal" /> Clients <Badge variant="outline" className="text-[10px]">{clients.length}</Badge></CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0">
        {isLoading ? (
          <div className="space-y-2 py-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />)}</div>
        ) : clients.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No client PGs in the live listings yet.</p>
        ) : (
          <div className="max-h-[300px] overflow-y-auto space-y-1.5 pr-1">
            {clients.map(([oid, c]) => (
              <div key={oid} className="rounded-lg border border-border px-2.5 py-2 flex items-center gap-2">
                <span className="size-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-[11px] font-semibold flex items-center justify-center shrink-0" aria-hidden>
                  {(c.name || '?').slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground">{c.pgs} PG{c.pgs > 1 ? 's' : ''} · {c.live} live</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ────────────────────────────────────────────────────────────
// Workplace root
// ────────────────────────────────────────────────────────────

export default function Workplace({
  onCommand,
  onOpenTalk,
}: {
  onCommand: (text: string, agentId: string) => void;
  onOpenTalk: () => void;
}) {
  const [prefs, setPrefs] = useState<Record<PanelId, boolean>>(readPanelPrefs);
  const [openProject, setOpenProject] = useState<ProjectRow | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  useEffect(() => {
    try { window.localStorage.setItem(PANELS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
  }, [prefs]);

  const activePanels = PANELS.filter((p) => prefs[p.id]);
  const gridCols = activePanels.length <= 1 ? '' : activePanels.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3';

  const toggle = useCallback((id: PanelId, on: boolean) => {
    setPrefs((p) => ({ ...p, [id]: on }));
  }, []);

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
          <PanelLeftClose className="size-4 text-brand-teal" />
          Your workplace — command the team, watch the work happen, open project windows.
        </p>
        <Popover open={customizeOpen} onOpenChange={setCustomizeOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9" aria-label="Customise workplace panels">
              <Settings2 className="size-4" /> Customise
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-3">
            <p className="text-xs font-semibold mb-2">Panels in your workplace</p>
            <div className="space-y-2.5">
              {PANELS.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium flex items-center gap-1.5"><p.icon className="size-3.5 text-brand-teal" /> {p.label}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{p.hint}</p>
                  </div>
                  <Switch
                    checked={prefs[p.id]}
                    onCheckedChange={(v) => toggle(p.id, v)}
                    aria-label={`Toggle ${p.label} panel`}
                  />
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* The ONE Action Window — everything streams here */}
      <ActionWindow onCommand={onCommand} onOpenTalk={onOpenTalk} />

      {/* Customisable panels */}
      <div className={`grid gap-4 ${gridCols}`}>
        <AnimatePresence initial={false}>
          {activePanels.map((p) => (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
            >
              {p.id === 'projects' && <ProjectsPanel onOpenProject={setOpenProject} />}
              {p.id === 'working' && <WorkingPanel />}
              {p.id === 'pending' && <PendingPanel />}
              {p.id === 'reports' && <ReportsPanel onCommand={onCommand} />}
              {p.id === 'clients' && <ClientsPanel />}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Project Window */}
      <ProjectWindow project={openProject} onClose={() => setOpenProject(null)} onCommand={onCommand} />
    </div>
  );
}
