'use client';

/**
 * StayEg OS — Automations panel (n8n-style, built-in).
 *
 * The founder types what they want done in plain language; an AI brain
 * designs the automation (name, steps, schedule); the engine runs it on
 * time and every run is tracked with its full output.
 *
 * Zero cost: design + execution use the same free AI brain as the team.
 */

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Workflow, Loader2, Play, Pause, Trash2, Sparkles, RefreshCw, Clock,
  CheckCircle2, XCircle, ChevronDown, ChevronUp, Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { authFetch } from '@/lib/api-client';

interface AutomationStep {
  title: string;
  instruction: string;
}

interface AutomationRun {
  id: string;
  status: string;
  output: string;
  error: string | null;
  stepsDone: number;
  stepsTotal: number;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
}

interface Automation {
  id: string;
  name: string;
  description: string;
  prompt: string;
  steps: AutomationStep[];
  schedule: string;
  scheduleLabel: string;
  status: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastResult: string;
  runs: AutomationRun[];
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await authFetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function sendJson(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null; error?: string }> {
  try {
    const res = await authFetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, data, error: data && typeof data.error === 'string' ? data.error : undefined };
  } catch {
    return { ok: false, data: null, error: 'Network error' };
  }
}

function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return `${Math.floor(hrs / 24)} d ago`;
}

function fmtNext(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const inMin = Math.round((d.getTime() - Date.now()) / 60000);
  if (inMin <= 0) return 'due now';
  if (inMin < 60) return `in ${inMin} min`;
  if (inMin < 60 * 24) return `in ${Math.round(inMin / 60)} h`;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
}

const RUN_BADGE: Record<string, string> = {
  RUNNING: 'bg-brand-teal/10 text-brand-teal',
  SUCCESS: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  FAILED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

export default function AutomationsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [designing, setDesigning] = useState(false);

  const anyRunning = (data: { automations?: Automation[] } | null | undefined) =>
    (data?.automations || []).some((a) => a.runs.some((r) => r.status === 'RUNNING'));

  const listQuery = useQuery({
    queryKey: ['automations'],
    queryFn: () => getJson<{ automations: Automation[]; schedules: Record<string, string> }>('/api/ai-team/automations'),
    enabled: open,
    refetchInterval: (query) => (anyRunning(query.state.data) ? 6000 : false),
    refetchOnWindowFocus: false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['automations'] });

  const designMutation = useMutation({
    mutationFn: async () => {
      const r = await sendJson('/api/ai-team/automations', 'POST', { prompt: prompt.trim() });
      return r;
    },
    onSuccess: (r) => {
      if (r.ok) {
        setFeedback({ ok: true, msg: 'Automation created — the AI turned your words into steps. Press Run now to try it.' });
        setPrompt('');
        invalidate();
      } else {
        setFeedback({ ok: false, msg: r.error || 'Could not design the automation — try rephrasing' });
      }
      setDesigning(false);
    },
    onError: () => {
      setFeedback({ ok: false, msg: 'Network error while creating the automation' });
      setDesigning(false);
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action, schedule }: { id: string; action: string; schedule?: string }) =>
      sendJson('/api/ai-team/automations', 'PATCH', { id, action, schedule }),
    onSuccess: (r, vars) => {
      if (r.ok) {
        setFeedback({ ok: true, msg: vars.action === 'run' ? 'Run started — the steps execute in the background, results appear below within a minute.' : String(r.data?.message || 'Done') });
      } else {
        setFeedback({ ok: false, msg: r.error || 'Action failed' });
      }
      invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => sendJson(`/api/ai-team/automations?id=${encodeURIComponent(id)}`, 'DELETE'),
    onSuccess: () => invalidate(),
  });

  const automations = listQuery.data?.automations || [];
  const schedules = listQuery.data?.schedules || {};

  const design = () => {
    if (!prompt.trim() || designing) return;
    setFeedback(null);
    setDesigning(true);
    designMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Workflow className="size-5 text-brand-teal" /> Automations — your AI workflows
          </DialogTitle>
          <DialogDescription>
            Describe a job in plain words. The AI builds the steps, runs them on schedule and tracks every result.
          </DialogDescription>
        </DialogHeader>

        {/* Creator */}
        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={'Example: "Every morning prepare a social media post plan with 3 Instagram ideas for StayEg"'}
            rows={2}
            className="text-sm resize-none bg-background"
            aria-label="Describe the automation"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Sparkles className="size-3 text-brand-teal" /> The AI picks the steps and the schedule — you can change both after.
            </p>
            <Button
              size="sm"
              className="bg-brand-teal hover:bg-brand-teal/90 text-white"
              disabled={!prompt.trim() || designing}
              onClick={design}
              aria-label="Create automation with AI"
            >
              {designing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {designing ? 'Designing…' : 'Create with AI'}
            </Button>
          </div>
        </div>

        {feedback && (
          <p className={`text-xs px-1 ${feedback.ok ? 'text-green-600 dark:text-green-400' : 'text-destructive'}`} role="status">
            {feedback.msg}
          </p>
        )}

        {/* List */}
        <ScrollArea className="flex-1 min-h-0 max-h-[52vh] pr-2">
          {listQuery.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
              <Loader2 className="size-4 animate-spin" /> Loading automations…
            </div>
          ) : automations.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <Workflow className="size-10 text-muted-foreground/40 mx-auto" />
              <p className="text-sm font-medium">No automations yet</p>
              <p className="text-xs text-muted-foreground">Type what you want done regularly above — the AI will build it for you.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {automations.map((a) => {
                const latest = a.runs[0];
                const isOpen = !!expanded[a.id];
                return (
                  <motion.div
                    key={a.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className="rounded-xl border border-border bg-background overflow-hidden"
                  >
                    <div className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                            {a.name}
                            <Badge variant="outline" className="text-[10px] gap-1">
                              <Clock className="size-2.5" /> {a.scheduleLabel}
                            </Badge>
                            {a.status === 'PAUSED' && (
                              <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 text-[10px]">PAUSED</Badge>
                            )}
                          </p>
                          {a.description && <p className="text-xs text-muted-foreground mt-0.5">{a.description}</p>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {a.status === 'ACTIVE' ? (
                            <Button variant="outline" size="sm" className="h-8" onClick={() => actionMutation.mutate({ id: a.id, action: 'pause' })} aria-label="Pause automation">
                              <Pause className="size-3.5" />
                            </Button>
                          ) : (
                            <Button variant="outline" size="sm" className="h-8" onClick={() => actionMutation.mutate({ id: a.id, action: 'resume' })} aria-label="Resume automation">
                              <Play className="size-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            className="h-8 bg-brand-teal hover:bg-brand-teal/90 text-white"
                            disabled={actionMutation.isPending || a.runs.some((r) => r.status === 'RUNNING')}
                            onClick={() => actionMutation.mutate({ id: a.id, action: 'run' })}
                            aria-label="Run automation now"
                          >
                            <Zap className="size-3.5" /> Run now
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-red-600 hover:text-red-700"
                            onClick={() => deleteMutation.mutate(a.id)}
                            aria-label="Delete automation"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Steps */}
                      <div className="flex flex-wrap gap-1.5">
                        {a.steps.map((s, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px] font-normal">
                            {i + 1}. {s.title}
                          </Badge>
                        ))}
                      </div>

                      {/* Meta row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        <span>Last run: {timeAgo(a.lastRunAt)}</span>
                        {a.schedule && <span>Next run: {fmtNext(a.nextRunAt)}</span>}
                        {latest && (
                          <span className="inline-flex items-center gap-1">
                            {latest.status === 'SUCCESS' && <CheckCircle2 className="size-3 text-green-600" />}
                            {latest.status === 'FAILED' && <XCircle className="size-3 text-red-600" />}
                            {latest.status === 'RUNNING' && <Loader2 className="size-3 animate-spin text-brand-teal" />}
                            {latest.status === 'RUNNING'
                              ? `running… ${latest.stepsDone}/${latest.stepsTotal} steps`
                              : `${latest.status.toLowerCase()} (${latest.stepsDone}/${latest.stepsTotal} steps)`}
                          </span>
                        )}
                      </div>

                      {/* Schedule picker */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <Select
                          value={a.schedule || 'manual'}
                          onValueChange={(v) => actionMutation.mutate({ id: a.id, action: 'schedule', schedule: v === 'manual' ? '' : v })}
                        >
                          <SelectTrigger className="h-8 w-[190px] text-xs" aria-label="Change schedule">
                            <SelectValue placeholder="Manual (Run now)" />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(schedules).map(([k, label]) => (
                              <SelectItem key={k || 'manual'} value={k || 'manual'}>{label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {a.lastResult && (
                          <span className="text-[11px] text-muted-foreground truncate max-w-[50%]">{a.lastResult.slice(0, 90)}</span>
                        )}
                      </div>

                      {/* Expand runs */}
                      {a.runs.length > 0 && (
                        <>
                          <button
                            className="flex items-center gap-1 text-[11px] font-medium text-brand-teal hover:underline"
                            onClick={() => setExpanded((e) => ({ ...e, [a.id]: !e[a.id] }))}
                            aria-expanded={isOpen}
                          >
                            {isOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                            {isOpen ? 'Hide' : 'Show'} run history ({a.runs.length})
                          </button>
                          {isOpen && (
                            <div className="space-y-2 pt-1">
                              {a.runs.map((r) => (
                                <div key={r.id} className="rounded-lg bg-muted/60 p-2.5 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <Badge className={`${RUN_BADGE[r.status] || 'bg-muted'} text-[10px]`}>
                                      {r.status === 'RUNNING' && <Loader2 className="size-2.5 animate-spin mr-1" />}
                                      {r.status}
                                    </Badge>
                                    <span className="text-[10px] text-muted-foreground">
                                      {r.trigger} · steps {r.stepsDone}/{r.stepsTotal} · {new Date(r.startedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}
                                    </span>
                                  </div>
                                  {r.error && <p className="text-[11px] text-red-600 dark:text-red-400">{r.error}</p>}
                                  {r.output && (
                                    <pre className="text-[11px] whitespace-pre-wrap break-words max-h-56 overflow-y-auto font-sans text-foreground/90 leading-relaxed">
                                      {r.output}
                                    </pre>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </ScrollArea>

        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="text-[10px] text-muted-foreground flex items-center gap-1">
            <RefreshCw className="size-3" /> Scheduled runs happen automatically on this machine and on Vercel.
          </p>
          <Button variant="outline" size="sm" onClick={() => invalidate()} aria-label="Refresh automations">
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
