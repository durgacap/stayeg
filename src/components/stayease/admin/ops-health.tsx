'use client';

/**
 * StayEg HQ — Ops Health (admin).
 *
 * The Autonomous Tech Team: a self-healing platform monitor that runs checks
 * every few minutes, diagnoses failures and applies fixes like a real tech
 * team. This view shows:
 *  - The latest run (status pill, run stats, manual "Run checks now")
 *  - A grid of individual check results (infrastructure → product → internal)
 *  - The issues & fixes pipeline with the full agent work-log timeline
 *
 * All data comes live from /api/ops/* via authFetch — no mock data.
 */

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity, AlertTriangle, Bot, CheckCircle2, ChevronDown, Clock, Cloud,
  Database, Globe, Loader2, Play, RefreshCw, RotateCcw, Server, ShieldCheck,
  Users, Wrench,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';

// ────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────

type CheckStatus = 'PASS' | 'WARN' | 'FAIL' | string;
type CheckGroup = 'infrastructure' | 'product' | 'internal' | string;
type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
type IssueStatus = 'OPEN' | 'DIAGNOSING' | 'FIXING' | 'RESOLVED' | 'FAILED' | string;

interface OpsCheckResult {
  id: string;
  label: string;
  group?: CheckGroup;
  status: CheckStatus;
  latencyMs?: number | null;
  detail?: string | null;
  severity?: Severity;
}

interface WorkLogEntry {
  at?: string;
  agent?: string;
  action?: string;
  result?: string;
}

interface OpsIssue {
  id: string;
  checkId?: string;
  title: string;
  severity?: Severity;
  status: IssueStatus;
  detail?: string | null;
  diagnosis?: string | null;
  fixPlan?: string | null;
  assignedAgent?: string | null;
  workLog?: string | null; // JSON string of WorkLogEntry[]
  attempts?: number;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface OpsStatusResponse {
  success?: boolean;
  lastRun: {
    id: string;
    status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL' | string;
    issuesFound?: number;
    issuesFixed?: number;
    durationMs?: number | null;
    trigger?: string;
    createdAt?: string;
  } | null;
  results: OpsCheckResult[];
  issues: OpsIssue[];
  counts: { open: number; resolved: number; autoFixed: number };
}

interface TickResponse {
  success?: boolean;
  ran?: boolean;
  status?: string;
  failing?: number;
  fixed?: number;
  openIssues?: number;
}

interface IssueActionResponse {
  success?: boolean;
  message?: string;
}

// ────────────────────────────────────────────────────────────
// Constants & helpers
// ────────────────────────────────────────────────────────────

const GROUP_ORDER: Record<string, number> = {
  infrastructure: 0,
  product: 1,
  internal: 2,
};

/** OPEN/DIAGNOSING/FIXING first, then FAILED, then RESOLVED. */
const ISSUE_STATUS_ORDER: Record<string, number> = {
  OPEN: 0,
  DIAGNOSING: 0,
  FIXING: 0,
  FAILED: 1,
  RESOLVED: 2,
};

const SEVERITY_BADGE: Record<string, { label: string; className: string }> = {
  CRITICAL: { label: 'Critical', className: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20' },
  HIGH: { label: 'High', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
  MEDIUM: { label: 'Medium', className: 'bg-muted text-muted-foreground border-transparent' },
  LOW: { label: 'Low', className: 'bg-muted/60 text-muted-foreground/80 border-transparent' },
};

const ISSUE_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  OPEN: { label: 'Open', className: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20' },
  DIAGNOSING: { label: 'Diagnosing', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
  FIXING: { label: 'Fixing', className: 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' },
  RESOLVED: { label: 'Resolved', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
  FAILED: { label: 'Fix failed', className: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20' },
};

const STATUS_DOT: Record<string, string> = {
  PASS: 'bg-emerald-500',
  WARN: 'bg-amber-500',
  FAIL: 'bg-red-500',
};

/** Icon key per check id — resolved against the static CHECK_ICONS map. */
function checkIconKey(id: string, group?: CheckGroup): string {
  const key = id.toLowerCase();
  if (/database|db\b|postgres|prisma|schema/.test(key)) return 'database';
  if (/server|host|disk|cpu|memory|process|uptime/.test(key)) return 'server';
  if (/cloud|storage|backup|cdn|bucket|s3/.test(key)) return 'cloud';
  if (/user|auth|session|signup|login|owner|admin/.test(key)) return 'users';
  if (/agent|worker|queue|internal|ops\b|fix/.test(key)) return 'wrench';
  if (group === 'infrastructure') return 'server';
  if (group === 'product') return 'globe';
  return 'wrench';
}

// Static icon map so JSX never creates components during render.
const CHECK_ICONS: Record<string, typeof Database> = {
  database: Database,
  server: Server,
  cloud: Cloud,
  globe: Globe,
  users: Users,
  wrench: Wrench,
};

function severityBadge(sev?: Severity) {
  return SEVERITY_BADGE[sev || 'MEDIUM'] || SEVERITY_BADGE.MEDIUM;
}

function issueStatusBadge(status?: IssueStatus) {
  return ISSUE_STATUS_BADGE[status || 'OPEN'] || ISSUE_STATUS_BADGE.OPEN;
}

function statusDot(status?: CheckStatus) {
  return STATUS_DOT[status || 'PASS'] || STATUS_DOT.PASS;
}

function ts(iso?: string | null): number {
  const t = iso ? new Date(iso).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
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

function timeAgo(iso?: string | null): string {
  const t = ts(iso);
  if (!t) return 'never';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function formatDuration(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Parse the workLog JSON string — never throws, returns [] on failure. */
function parseWorkLog(raw?: string | null): WorkLogEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object')
      .map((e) => ({
        at: typeof e.at === 'string' ? e.at : undefined,
        agent: typeof e.agent === 'string' ? e.agent : undefined,
        action: typeof e.action === 'string' ? e.action : undefined,
        result: typeof e.result === 'string' ? e.result : undefined,
      }));
  } catch {
    return [];
  }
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

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border p-3">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="size-4 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

function GridSkeleton({ cards }: { cards: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: cards }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="py-12 text-center text-muted-foreground">
      <ShieldCheck className="size-10 mx-auto mb-2 opacity-50" />
      <p className="text-sm max-w-sm mx-auto">{message}</p>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Main view
// ────────────────────────────────────────────────────────────

export function OpsHealthView() {
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);
  const { showToast } = useAppStore();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<OpsStatusResponse>({
    queryKey: ['ops-status'],
    queryFn: async () => {
      const res = await authFetch('/api/ops/status');
      if (!res.ok) throw new Error('Failed to load ops status');
      return res.json() as Promise<OpsStatusResponse>;
    },
    refetchInterval: 60_000,
  });

  const tickMutation = useMutation({
    mutationFn: async (): Promise<TickResponse> => {
      const res = await authFetch('/api/ops/tick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      });
      if (!res.ok) throw new Error('Failed to run checks');
      return res.json() as Promise<TickResponse>;
    },
    onSuccess: (v) => {
      queryClient.invalidateQueries({ queryKey: ['ops-status'] });
      if (v.ran === false) {
        showToast('A check run is already in progress — try again shortly');
      } else if (v.status === 'HEALTHY') {
        showToast('Checks ran — all systems healthy');
      } else if (typeof v.failing === 'number' && v.failing > 0) {
        showToast(`Checks ran — ${v.failing} check${v.failing === 1 ? '' : 's'} failing, agents on it`);
      } else {
        showToast('Checks ran — status updated');
      }
    },
    onError: (err: Error) => showToast(err.message || 'Failed to run checks'),
  });

  const issueActionMutation = useMutation({
    mutationFn: async ({ issueId, action }: { issueId: string; action: 'retry' | 'resolve' | 'reopen' }) => {
      const res = await authFetch('/api/ops/issue-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issueId, action }),
      });
      if (!res.ok) throw new Error('Failed to run the issue action');
      return res.json() as Promise<IssueActionResponse>;
    },
    onSuccess: (v, variables) => {
      queryClient.invalidateQueries({ queryKey: ['ops-status'] });
      showToast(v.message || `Issue ${variables.action === 'retry' ? 'retry started' : variables.action === 'resolve' ? 'marked resolved' : 'reopened'}`);
    },
    onError: (err: Error) => showToast(err.message || 'Action failed'),
  });

  const results = useMemo(() => {
    const list = data?.results || [];
    return [...list].sort(
      (a, b) => (GROUP_ORDER[a.group ?? ''] ?? 3) - (GROUP_ORDER[b.group ?? ''] ?? 3),
    );
  }, [data?.results]);

  const issues = useMemo(() => {
    const list = data?.issues || [];
    return [...list].sort((a, b) => {
      const d = (ISSUE_STATUS_ORDER[a.status] ?? 3) - (ISSUE_STATUS_ORDER[b.status] ?? 3);
      if (d !== 0) return d;
      return ts(b.updatedAt) - ts(a.updatedAt);
    });
  }, [data?.issues]);

  const lastRun = data?.lastRun ?? null;
  const counts = data?.counts;
  const totallyEmpty = !isLoading && !isError && results.length === 0 && issues.length === 0;

  const selectIssueByCheck = (checkId: string) => {
    const issue = issues.find((i) => i.checkId === checkId);
    if (issue) setExpandedIssueId(issue.id);
  };

  // ── Loading ──
  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 rounded-xl" />
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="size-4 text-brand-teal" />
              System checks
            </CardTitle>
            <p className="text-xs text-muted-foreground">Loading the latest monitor run…</p>
          </CardHeader>
          <CardContent>
            <GridSkeleton cards={3} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Wrench className="size-4 text-brand-teal" />
              Issues &amp; fixes
            </CardTitle>
            <p className="text-xs text-muted-foreground">Loading issues…</p>
          </CardHeader>
          <CardContent>
            <ListSkeleton rows={3} />
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Error ──
  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          <AlertTriangle className="size-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm mb-3">Could not load the ops status feed.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="size-3.5" /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Header card */}
      <Card>
        <CardHeader className="pb-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="size-4 text-brand-teal" />
                Autonomous Tech Team
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground max-w-md">
                Monitors the platform every few minutes, finds failures, fixes and verifies — like a real tech team.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LastRunPill lastRun={lastRun} />
              <span className="text-xs text-muted-foreground">
                Last run {timeAgo(lastRun?.createdAt)}
              </span>
              <Button
                size="sm"
                onClick={() => tickMutation.mutate()}
                disabled={tickMutation.isPending}
                className="gap-1.5"
              >
                {tickMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                Run checks now
              </Button>
            </div>
          </div>
        </CardHeader>
        {lastRun && (
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <StatChip label="checks run" value={results.length} />
              <StatChip label="issues found" value={lastRun.issuesFound ?? 0} />
              <StatChip label="issues fixed" value={lastRun.issuesFixed ?? 0} />
              <StatChip label="run time" value={formatDuration(lastRun.durationMs)} />
              <StatChip label="trigger" value={lastRun.trigger || 'auto'} />
            </div>
          </CardContent>
        )}
      </Card>

      {totallyEmpty ? (
        <Card>
          <CardContent>
            <EmptyState message="No issues recorded — the monitor just started or everything is healthy." />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 2. System check results grid */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="size-4 text-brand-teal" />
                System checks
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Results from the latest run — infrastructure first, then product, then internal. Click a failing check to open its issue.
              </p>
            </CardHeader>
            <CardContent>
              {results.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No check results recorded yet — the monitor has not completed a run.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((r) => (
                    <SystemResultCard
                      key={r.id}
                      result={r}
                      onClick={r.status === 'FAIL' ? () => selectIssueByCheck(r.id) : undefined}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Issues & fixes */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Wrench className="size-4 text-brand-teal" />
                  Issues &amp; fixes
                </CardTitle>
                <div className="flex flex-wrap gap-2">
                  <StatChip label="open" value={counts?.open ?? issues.filter((i) => i.status !== 'RESOLVED').length} />
                  <StatChip label="resolved" value={counts?.resolved ?? issues.filter((i) => i.status === 'RESOLVED').length} />
                  <StatChip label="auto-fixed" value={counts?.autoFixed ?? 0} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Every failure the team found, with the agent diagnosis, fix plan and full work log.
              </p>
            </CardHeader>
            <CardContent>
              {issues.length === 0 ? (
                <EmptyState message="No issues recorded — the monitor just started or everything is healthy." />
              ) : (
                <div className="max-h-96 overflow-y-auto hq-scroll space-y-2 pr-1">
                  {issues.map((issue) => (
                    <IssueRow
                      key={issue.id}
                      issue={issue}
                      expanded={expandedIssueId === issue.id}
                      onToggle={() =>
                        setExpandedIssueId((cur) => (cur === issue.id ? null : issue.id))
                      }
                      onAction={(action) =>
                        issueActionMutation.mutate({ issueId: issue.id, action })
                      }
                      actionPending={issueActionMutation.isPending}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Sub components
// ────────────────────────────────────────────────────────────

function LastRunPill({ lastRun }: { lastRun: OpsStatusResponse['lastRun'] }) {
  if (!lastRun) {
    return (
      <Badge variant="outline" className="bg-muted text-muted-foreground border-transparent gap-1.5">
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        No run yet
      </Badge>
    );
  }
  if (lastRun.status === 'HEALTHY') {
    return (
      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 gap-1.5">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        All systems healthy
      </Badge>
    );
  }
  if (lastRun.status === 'DEGRADED') {
    return (
      <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 gap-1.5">
        <span className="size-1.5 rounded-full bg-amber-500" />
        Degraded
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20 gap-1.5">
      <span className="size-1.5 rounded-full bg-red-500" />
      Critical
    </Badge>
  );
}

function SystemResultCard({ result, onClick }: { result: OpsCheckResult; onClick?: () => void }) {
  const Icon = CHECK_ICONS[checkIconKey(result.id, result.group)] || Wrench;
  const sev = severityBadge(result.severity);
  const inner = (
    <>
      <div className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-teal/10 text-brand-teal">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground truncate">{result.label}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {(result.group || 'check') + (result.latencyMs != null ? ` · ${result.latencyMs}ms` : '')}
          </p>
        </div>
        <span className={cn('size-2.5 shrink-0 rounded-full', statusDot(result.status))} />
      </div>
      {result.detail && (
        <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">{result.detail}</p>
      )}
      {result.status === 'FAIL' && (
        <div className="mt-1.5">
          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 gap-1', sev.className)}>
            <AlertTriangle className="size-2.5" />
            {sev.label}
          </Badge>
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        onClick={onClick}
        className="w-full text-left rounded-xl border p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
      >
        {inner}
      </button>
    );
  }
  return <div className="rounded-xl border p-3">{inner}</div>;
}

function IssueRow({
  issue, expanded, onToggle, onAction, actionPending,
}: {
  issue: OpsIssue;
  expanded: boolean;
  onToggle: () => void;
  onAction: (action: 'retry' | 'resolve' | 'reopen') => void;
  actionPending: boolean;
}) {
  const sev = severityBadge(issue.severity);
  const status = issueStatusBadge(issue.status);
  const workLog = useMemo(() => parseWorkLog(issue.workLog), [issue.workLog]);
  const canRetry = issue.status === 'OPEN' || issue.status === 'FAILED';
  const canResolve = issue.status === 'OPEN' || issue.status === 'FAILED';
  const canReopen = issue.status === 'RESOLVED' || issue.status === 'FAILED';

  return (
    <div className="rounded-xl border">
      <button
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full text-left flex items-start gap-3 p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40 rounded-xl"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', sev.className)}>
              {sev.label}
            </Badge>
            <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', status.className)}>
              {status.label}
            </Badge>
            <span className="text-sm font-semibold text-foreground">{issue.title}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            {issue.assignedAgent && (
              <span className="inline-flex items-center gap-1">
                <Bot className="size-3" />
                {issue.assignedAgent}
              </span>
            )}
            <span>attempts: {issue.attempts ?? 0}</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              {shortDate(issue.updatedAt || issue.createdAt) || 'recently'}
            </span>
          </div>
        </div>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            expanded && 'rotate-180',
          )}
        />
      </button>

      {expanded && (
        <div className="border-t px-3 py-3 space-y-3">
          {issue.detail && (
            <p className="text-xs text-foreground/90">{issue.detail}</p>
          )}

          {issue.diagnosis && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                CTO diagnosis
              </p>
              <p className="text-xs text-muted-foreground">{issue.diagnosis}</p>
            </div>
          )}

          {issue.fixPlan && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                Fix plan
              </p>
              <p className="text-xs text-muted-foreground">{issue.fixPlan}</p>
            </div>
          )}

          {workLog.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
                Work log
              </p>
              <ol className="relative ml-2 space-y-2 border-l border-border/60">
                {workLog.map((entry, i) => (
                  <li key={i} className="relative ml-4 pl-3">
                    <span className="absolute -left-[5px] top-1.5 size-2 rounded-full bg-brand-teal/70" />
                    <p className="text-xs leading-relaxed">
                      <span className="font-semibold text-foreground">{entry.agent || 'Agent'}</span>{' '}
                      {entry.action}
                      {entry.result && (
                        <span className="text-muted-foreground"> — {entry.result}</span>
                      )}
                    </p>
                    {entry.at && (
                      <p className="text-[10px] text-muted-foreground">{shortDate(entry.at)}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {(canRetry || canResolve || canReopen) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {canRetry && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={actionPending}
                  onClick={() => onAction('retry')}
                  className="gap-1.5"
                >
                  {actionPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                  Retry fix
                </Button>
              )}
              {canResolve && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={actionPending}
                  onClick={() => onAction('resolve')}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="size-3.5" />
                  Mark resolved
                </Button>
              )}
              {canReopen && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={actionPending}
                  onClick={() => onAction('reopen')}
                  className="gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  Reopen
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
