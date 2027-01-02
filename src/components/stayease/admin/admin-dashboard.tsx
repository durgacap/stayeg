'use client';

/**
 * StayEg HQ — Company OS (admin console shell).
 *
 * Redesigned as a real startup's internal operating system:
 *  - Persistent sidebar (collapsible on desktop, drawer on mobile) with live
 *    pending-count badges per module
 *  - Sticky command bar with global search, Live pulse + "updated Ns ago",
 *    auto-refresh toggle and manual refresh
 *  - Mission Control: real-time KPI grid, a single Approval Inbox for every
 *    queue (PG listings, owner signups, directory claims), live signals feed
 *    and platform health
 *  - PG Verification with status chips, sorting and an inline detail dialog
 *  - Company HQ (BizMeals OS) and the AI Team hub stay as their own modules
 *
 * Real-time: the overview snapshot refetches every 20s (toggleable) plus on
 * window focus, so the founder sees new signups/claims/tickets without a
 * manual reload.
 */

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import {
  Shield, Check, X, AlertTriangle, Building2, Users, Search,
  Eye, Loader2, Star, MapPin, BadgeCheck, UserCheck, FileCheck, Bot,
  LayoutDashboard, Activity, RefreshCw, LifeBuoy, TrendingUp,
  Menu, PanelLeftClose, PanelLeftOpen, ChevronRight, Inbox,
  Radio, Zap, Clock, ArrowUpRight, ArrowUpDown, LogOut, ChevronDown,
  UserCog, KeyRound, FileText, MessageSquare,
} from 'lucide-react';
import { AdminInboxView } from '@/components/stayease/admin/admin-inbox';
import { AdminSubmissionsView } from '@/components/stayease/admin/admin-submissions';
import { OpsHealthView } from '@/components/stayease/admin/ops-health';
import OwnerApproval from './owner-approval';
import ClaimApprovals from './claim-approvals';
import AdminLogin from './admin-login';
import { AdminAccountsView, AgentAccessView } from './admin-access';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { STATUSES } from '@/lib/constants';
import { cn } from '@/lib/utils';

// BizMeals Company OS — internal CRM/HR/projects/support console (lazy chunk)
const HQConsole = dynamic(() => import('@/components/stayease/hq/console'), {
  ssr: false,
  loading: () => (
    <div className="py-16 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  ),
});

// AI Agent Team HQ — always-on AI teammates (lazy chunk)
const AgentTeamHub = dynamic(() => import('@/components/stayease/ai-team/agent-team-hub'), {
  ssr: false,
  loading: () => (
    <div className="py-16 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  ),
});

// Project Report — the Figma-style project file, admin-only (lazy chunk)
const ProjectReportView = dynamic(() => import('./project-report'), {
  ssr: false,
  loading: () => (
    <div className="py-16 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
  ),
});

// Notifications bell (live popover, shared with the main app header)
const NotificationsPanel = dynamic(() => import('@/components/stayease/notifications-panel'), {
  ssr: false,
});

// ────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────

type SectionKey = 'overview' | 'inbox' | 'submissions' | 'ops' | 'verification' | 'claims' | 'owner-approval' | 'hq' | 'ai-team' | 'report' | 'admins' | 'agents';

const SECTION_KEYS: SectionKey[] = ['overview', 'inbox', 'submissions', 'ops', 'verification', 'claims', 'owner-approval', 'hq', 'ai-team', 'report', 'admins', 'agents'];

// The active section survives reloads: stored in sessionStorage AND mirrored
// to ?tab= in the URL so a refresh, a deep link or a stray reload always
// restores the module the founder was actually working in (never silently
// jumps back to Mission Control).
const SECTION_STORAGE_KEY = 'stayeg-admin-section';

function readInitialSection(): SectionKey {
  if (typeof window === 'undefined') return 'overview';
  try {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab && SECTION_KEYS.includes(tab as SectionKey)) return tab as SectionKey;
    const saved = sessionStorage.getItem(SECTION_STORAGE_KEY);
    if (saved && SECTION_KEYS.includes(saved as SectionKey)) return saved as SectionKey;
  } catch { /* storage unavailable — default is fine */ }
  return 'overview';
}

interface PgRow {
  id: string;
  name: string;
  address?: string;
  city?: string;
  gender?: string;
  price?: number;
  status: string;
  rating?: number;
  totalReviews?: number;
  isVerified?: boolean;
  is_verified?: boolean;
  createdAt?: string;
  created_at?: string;
  owner?: { name?: string } | null;
  images?: string[] | string;
  description?: string;
  amenities?: string[];
  rooms?: { beds?: unknown[] }[];
}

interface UserRow {
  id?: string;
  name?: string;
  email?: string;
  role: string;
}

interface ClaimRow {
  id: string;
  directoryName?: string;
  ownerName?: string;
  phone?: string;
  claimRole?: string;
  submittedAt?: string;
  status: string;
  listing?: { name?: string } | null;
}

interface OwnerRow {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  created_at?: string;
}

interface TicketRow {
  id: string;
  status?: string;
  assignee?: string;
  pgName?: string;
  tenantName?: string;
}

interface OverviewData {
  pgs: PgRow[];
  users: UserRow[];
  claims: ClaimRow[];
  claimStats: { total: number; submitted: number; approved: number; rejected: number };
  pendingOwners: OwnerRow[];
  approvedOwners: OwnerRow[];
  ownerDemoMode: boolean;
  tickets: TicketRow[];
  ticketStats: { total: number; open: number; inProgress: number; resolved: number; unassigned: number };
  health: { status?: string; version?: string; environment?: string; timestamp?: string } | null;
}

interface Signal {
  icon: typeof Building2;
  tone: string;
  text: string;
  at?: string;
}

// ────────────────────────────────────────────────────────────
// Constants & helpers
// ────────────────────────────────────────────────────────────

const OVERVIEW_REFRESH_MS = 20_000;

const NAV_GROUPS: {
  group: string;
  items: { key: SectionKey; label: string; icon: typeof LayoutDashboard; badgeKey?: 'attention' | 'pendingPGs' | 'claims' | 'owners' }[];
}[] = [
  {
    group: 'Overview',
    items: [
      { key: 'overview', label: 'Mission Control', icon: LayoutDashboard, badgeKey: 'attention' },
      { key: 'inbox', label: 'Visitor Inbox', icon: MessageSquare },
      { key: 'ops', label: 'Ops Health', icon: Activity },
    ],
  },
  {
    group: 'Platform Operations',
    items: [
      { key: 'verification', label: 'PG Verification', icon: BadgeCheck, badgeKey: 'pendingPGs' },
      { key: 'claims', label: 'PG Claims', icon: FileCheck, badgeKey: 'claims' },
      { key: 'owner-approval', label: 'Owner Approvals', icon: UserCheck, badgeKey: 'owners' },
      { key: 'submissions', label: 'Offers & Feedback', icon: Inbox },
    ],
  },
  {
    group: 'Company',
    items: [
      { key: 'hq', label: 'Company HQ', icon: Building2 },
      { key: 'ai-team', label: 'AI Team', icon: Bot },
      { key: 'report', label: 'Project Report', icon: FileText },
    ],
  },
  {
    group: 'Control',
    items: [
      { key: 'admins', label: 'Admin Accounts', icon: UserCog },
      { key: 'agents', label: 'AI Agents Access', icon: KeyRound },
    ],
  },
];

const SECTION_META: Record<SectionKey, { title: string; subtitle: string }> = {
  overview: { title: 'Mission Control', subtitle: 'Real-time pulse of the StayEg platform' },
  inbox: { title: 'Visitor Inbox', subtitle: 'Recorded public chats and captured visitor leads' },
  submissions: { title: 'Offers & Feedback', subtitle: '1-year free offer claims, tenant & owner reviews, contact requests, and guest CRM' },
  ops: { title: 'Ops Health', subtitle: 'The Autonomous Tech Team — monitors, finds failures and fixes the platform' },
  verification: { title: 'PG Verification', subtitle: 'Review, approve and publish PG listings' },
  claims: { title: 'PG Claims', subtitle: 'Owner claims on directory listings' },
  'owner-approval': { title: 'Owner Approvals', subtitle: 'PG Owner signup review' },
  hq: { title: 'Company HQ', subtitle: 'BizMeals Company OS — CRM, projects, HR, payroll' },
  'ai-team': { title: 'AI Team', subtitle: 'Expert AI agents working for StayEg 24/7' },
  report: { title: 'Project Report', subtitle: 'The full StayEg project file — design, plan and investor package', },
  admins: { title: 'Admin Accounts', subtitle: 'Main admin creates and manages every admin login' },
  agents: { title: 'AI Agents Access', subtitle: 'Switch every AI brain on or off from here' },
};

const TONES: Record<string, string> = {
  teal: 'bg-brand-teal/10 text-brand-teal',
  amber: 'bg-amber-500/10 text-amber-600',
  purple: 'bg-purple-500/10 text-purple-600',
  green: 'bg-emerald-500/10 text-emerald-600',
  rose: 'bg-rose-500/10 text-rose-600',
  sky: 'bg-sky-500/10 text-sky-600',
  orange: 'bg-orange-500/10 text-orange-600',
};

const SCROLLBAR_CSS = `
.hq-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.hq-scroll::-webkit-scrollbar-track { background: transparent; }
.hq-scroll::-webkit-scrollbar-thumb { background: rgba(120,120,130,0.28); border-radius: 999px; }
.hq-scroll::-webkit-scrollbar-thumb:hover { background: rgba(120,120,130,0.45); }
`;

function timeAgo(iso?: string | number | null): string {
  if (!iso) return 'recently';
  const t = typeof iso === 'number' ? iso : new Date(iso).getTime();
  if (!t || Number.isNaN(t)) return 'recently';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function statusColor(status: string) {
  return STATUSES.PG[status as keyof typeof STATUSES.PG]?.color || 'bg-muted text-muted-foreground';
}

function statusLabel(status: string) {
  return STATUSES.PG[status as keyof typeof STATUSES.PG]?.label || status;
}

function genderLabel(g?: string) {
  return g === 'MALE' ? 'Boys' : g === 'FEMALE' ? 'Girls' : 'Unisex';
}

function pgTime(pg: PgRow): number {
  const t = new Date(pg.createdAt || pg.created_at || 0).getTime();
  return Number.isNaN(t) ? 0 : t;
}

async function jsonOf(res: Response | undefined): Promise<unknown> {
  try { return res ? await res.json() : null; } catch { return null; }
}

async function fetchOverview(): Promise<OverviewData> {
  const [pgsR, usersR, claimsR, ownersR, ticketsR, healthR] = await Promise.allSettled([
    authFetch('/api/pgs?scope=admin'),
    authFetch('/api/auth'),
    authFetch('/api/pg-directory/claim/admin'),
    authFetch('/api/admin/approve-owner'),
    authFetch('/api/hq/tickets'),
    fetch('/api/health'),
  ]);

  const val = async (r: PromiseSettledResult<Response>, okOnly = true): Promise<unknown> => {
    if (r.status !== 'fulfilled') return null;
    if (okOnly && !r.value.ok) return null;
    return jsonOf(r.value);
  };

  const [pgsJson, usersJson, claimsJson, ownersJson, ticketsJson, healthJson] = await Promise.all([
    val(pgsR), val(usersR), val(claimsR), val(ownersR), val(ticketsR), val(healthR),
  ]);

  // GET /api/auth returns { users: [...] } — an OBJECT, not an array. The
  // dashboard previously did users.filter() on it and CRASHED on every load.
  const rawUsers = Array.isArray(usersJson)
    ? usersJson
    : Array.isArray((usersJson as { users?: unknown[] } | null)?.users)
      ? (usersJson as { users: unknown[] }).users
      : [];

  const claimsBody = (claimsJson ?? {}) as { claims?: ClaimRow[]; stats?: Partial<OverviewData['claimStats']> };
  const ownersBody = (ownersJson ?? {}) as { demo?: boolean; pending?: OwnerRow[]; approved?: OwnerRow[] };
  const ticketsBody = (ticketsJson ?? {}) as { success?: boolean; data?: { tickets?: TicketRow[]; stats?: Partial<OverviewData['ticketStats']> } };

  return {
    pgs: Array.isArray(pgsJson) ? (pgsJson as PgRow[]) : [],
    users: rawUsers as UserRow[],
    claims: Array.isArray(claimsBody.claims) ? claimsBody.claims : [],
    claimStats: {
      total: claimsBody.stats?.total ?? (claimsBody.claims?.length ?? 0),
      submitted: claimsBody.stats?.submitted ?? 0,
      approved: claimsBody.stats?.approved ?? 0,
      rejected: claimsBody.stats?.rejected ?? 0,
    },
    pendingOwners: Array.isArray(ownersBody.pending) ? ownersBody.pending : [],
    approvedOwners: Array.isArray(ownersBody.approved) ? ownersBody.approved : [],
    ownerDemoMode: ownersBody.demo === true,
    tickets: ticketsBody?.data?.tickets ?? [],
    ticketStats: {
      total: ticketsBody?.data?.stats?.total ?? 0,
      open: ticketsBody?.data?.stats?.open ?? 0,
      inProgress: ticketsBody?.data?.stats?.inProgress ?? 0,
      resolved: ticketsBody?.data?.stats?.resolved ?? 0,
      unassigned: ticketsBody?.data?.stats?.unassigned ?? 0,
    },
    health: (healthJson ?? null) as OverviewData['health'],
  };
}

// ────────────────────────────────────────────────────────────
// Shared moderation hooks (used by Mission Control + Verification)
// ────────────────────────────────────────────────────────────

function usePgModeration() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  return useMutation({
    mutationFn: async ({ id, status, isVerified }: { id: string; status: string; isVerified: boolean }) => {
      const res = await authFetch('/api/pgs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, isVerified }),
      });
      if (!res.ok) throw new Error('Failed to update PG');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-pgs'] });
      showToast('PG status updated');
    },
    onError: () => showToast('Failed to update PG status'),
  });
}

function useOwnerApprovalAction() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  return useMutation({
    mutationFn: async ({ userId, action, reason }: { userId: string; action: 'approve' | 'reject'; reason?: string }) => {
      const res = await authFetch('/api/admin/approve-owner', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action, reason }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.success === false) throw new Error(body?.error || 'Action failed');
      return body;
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast(v.action === 'approve' ? 'Owner approved' : 'Owner application rejected');
    },
    onError: (e: Error) => showToast(e.message || 'Action failed'),
  });
}

function useClaimAction() {
  const queryClient = useQueryClient();
  const { showToast } = useAppStore();
  return useMutation({
    mutationFn: async ({ claimId, action }: { claimId: string; action: 'approve' | 'reject' }) => {
      const res = await authFetch('/api/pg-directory/claim/admin', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimId, action }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to process claim');
      return body;
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-claims'] });
      showToast(v.action === 'approve' ? 'Claim approved' : 'Claim rejected');
    },
    onError: (e: Error) => showToast(e.message || 'Failed to process claim'),
  });
}

// ────────────────────────────────────────────────────────────
// Root shell
// ────────────────────────────────────────────────────────────

export default function AdminDashboard() {
  const { currentUser, logout } = useAppStore();
  const queryClient = useQueryClient();

  // ── Admin gate: the dashboard only opens for a REAL admin session ──
  // The dedicated admin login (ID + password, no OTP) is rendered when the
  // stored JWT is missing or not an ADMIN token. A plain fetch is used
  // (NOT authFetch) so a non-admin browsing the app never gets auto-logged
  // out by this check.
  const [gateState, setGateState] = useState<'checking' | 'ok' | 'denied'>('checking');
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('stayeg-jwt-token') : null;
        const res = await fetch('/api/admin/auth/session', {
          headers: token ? { authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (!cancelled) setGateState(res.ok ? 'ok' : 'denied');
      } catch {
        if (!cancelled) setGateState('denied');
      }
    };
    check();
    return () => { cancelled = true; };
  }, []);

  // Restored from ?tab= (deep link) or sessionStorage — never silently resets
  const [section, setSection] = useState<SectionKey>(readInitialSection);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [nowTick, setNowTick] = useState(0);

  // Global search drives the PG Verification module
  const [searchQuery, setSearchQuery] = useState('');
  const [pgFilter, setPgFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Shared detail dialog (opened from inbox or verification table)
  const [detailPG, setDetailPG] = useState<PgRow | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // 1s ticker so "updated Ns ago" always feels alive
  useEffect(() => {
    const i = setInterval(() => setNowTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, []);

  // ── AI-team worker heartbeat ─────────────────────────────────────────────
  // Production cadence fix: while the founder has this dashboard open, ping
  // /api/ai-team/automations/tick every 60s so due automations run and TODO
  // tasks get claimed and executed live (sandbox keep-alive and the daily
  // Vercel cron are the fallbacks). Only fires when the tab is visible.
  useEffect(() => {
    if (gateState !== 'ok') return;
    let stopped = false;
    const ping = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('stayeg-jwt-token') : null;
        await fetch('/api/ai-team/automations/tick', {
          headers: token ? { authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
      } catch {
        // Heartbeat is best-effort; a missed tick is retried next interval
      }
    };
    ping();
    const i = setInterval(ping, 60_000);
    return () => { stopped = true; clearInterval(i); };
  }, [gateState]);

  const { data, isLoading, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: fetchOverview,
    refetchInterval: autoRefresh ? OVERVIEW_REFRESH_MS : false,
    refetchOnWindowFocus: true,
  });

  const pgMutation = usePgModeration();

  const o: OverviewData = data ?? {
    pgs: [], users: [], claims: [],
    claimStats: { total: 0, submitted: 0, approved: 0, rejected: 0 },
    pendingOwners: [], approvedOwners: [], ownerDemoMode: false,
    tickets: [], ticketStats: { total: 0, open: 0, inProgress: 0, resolved: 0, unassigned: 0 },
    health: null,
  };

  const metrics = useMemo(() => {
    const pendingPGs = o.pgs.filter((p) => p.status === 'PENDING').length;
    const approvedPGs = o.pgs.filter((p) => p.status === 'APPROVED').length;
    const rejectedPGs = o.pgs.filter((p) => p.status === 'REJECTED').length;
    const ownerCount = o.users.filter((u) => u.role === 'OWNER').length;
    const tenantCount = o.users.filter((u) => u.role === 'TENANT').length;
    const adminCount = o.users.filter((u) => u.role === 'ADMIN').length;
    const claimsSubmitted = o.claimStats.submitted;
    const pendingOwners = o.pendingOwners.length;
    const openTickets = o.ticketStats.open + o.ticketStats.inProgress;
    const attentionTotal = pendingPGs + claimsSubmitted + pendingOwners + openTickets;
    return { pendingPGs, approvedPGs, rejectedPGs, ownerCount, tenantCount, adminCount, claimsSubmitted, pendingOwners, openTickets, attentionTotal };
  }, [o]);

  // "updated Ns ago" — recomputed on every 1s tick
  const updatedAgo = timeAgo(dataUpdatedAt || null);
  void nowTick;

  const navigate = (key: SectionKey) => {
    setSection(key);
    setMobileNav(false);
    // Mirror the active module to sessionStorage + URL so reloads restore it
    try {
      sessionStorage.setItem(SECTION_STORAGE_KEY, key);
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'ADMIN_DASHBOARD');
      url.searchParams.set('tab', key);
      window.history.replaceState(
        { ...(window.history.state || {}), stayegView: 'ADMIN_DASHBOARD' },
        '',
        `${url.pathname}?${url.searchParams.toString()}`
      );
    } catch { /* noop */ }
  };

  const openDetail = (pg: PgRow) => {
    setDetailPG(pg);
    setDetailOpen(true);
  };

  const handleRefresh = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['admin-pgs'] });
    queryClient.invalidateQueries({ queryKey: ['admin-claims'] });
  };

  const meta = SECTION_META[section];

  // ── Gate rendering: dedicated admin login (ID + password only) ──
  if (gateState === 'checking') {
    return (
      <div className="min-h-screen bg-muted/40 flex items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (gateState === 'denied') {
    return <AdminLogin />;
  }

  const sidebarNav = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto hq-scroll px-3 py-3 space-y-4" aria-label="Admin navigation">
      {NAV_GROUPS.map((grp) => (
        <div key={grp.group}>
          {!collapsed && (
            <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {grp.group}
            </p>
          )}
          <div className="space-y-1">
            {grp.items.map((item) => {
              const active = section === item.key;
              const badgeVal =
                item.badgeKey === 'attention' ? metrics.attentionTotal
                : item.badgeKey === 'pendingPGs' ? metrics.pendingPGs
                : item.badgeKey === 'claims' ? metrics.claimsSubmitted
                : item.badgeKey === 'owners' ? metrics.pendingOwners
                : 0;
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(item.key)}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group relative w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40',
                    active
                      ? 'bg-gradient-to-r from-brand-teal/15 to-brand-teal/5 text-brand-teal'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                    collapsed && !isMobile && 'justify-center px-0',
                  )}
                >
                  {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-brand-teal" />}
                  <item.icon className={cn('size-[18px] shrink-0', active && 'text-brand-teal')} />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  {badgeVal > 0 && (
                    <span
                      className={cn(
                        'ml-auto inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold',
                        active ? 'bg-brand-teal text-white' : 'bg-amber-500/15 text-amber-600',
                        collapsed && !isMobile && 'absolute top-1 right-1 ml-0',
                      )}
                    >
                      {badgeVal > 99 ? '99+' : badgeVal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const sidebarFooter = (
    <div className={cn('px-3 pb-3 pt-2 border-t', collapsed && 'px-2')}>
      <div className={cn('flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-2', collapsed && 'justify-center px-0 bg-transparent')}>
        <span className={cn('relative flex size-2 shrink-0')}>
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground truncate">Systems operational</p>
            <p className="text-[10px] text-muted-foreground">StayEg Company OS v1.2</p>
          </div>
        )}
      </div>
    </div>
  );

  const brandBlock = (
    <div className={cn('flex items-center gap-2.5 px-4 h-14 shrink-0 border-b', collapsed && 'justify-center px-0')}>
      <div className="size-9 rounded-xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center shadow-md shadow-brand-teal/20 shrink-0">
        <Shield className="size-4.5 text-white" />
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground leading-tight">StayEg HQ</p>
          <p className="text-[10px] text-muted-foreground leading-tight">Company Operating System</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/40 flex">
      <style>{SCROLLBAR_CSS}</style>

      {/* ── Desktop sidebar ── */}
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 border-r bg-card transition-[width] duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        {brandBlock}
        {sidebarNav()}
        {sidebarFooter}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="absolute -right-3 top-16 z-20 size-6 rounded-full border bg-card shadow-sm flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}
        </button>
      </aside>

      {/* ── Mobile sidebar drawer ── */}
      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" className="p-0 w-72 bg-card">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          <div className="flex h-full flex-col">
            {brandBlock}
            {sidebarNav(true)}
            {sidebarFooter}
          </div>
        </SheetContent>
      </Sheet>

      {/* ── Main column ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Command bar */}
        <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-md border-b">
          <div className="flex items-center gap-3 px-3 sm:px-5 h-14">
            <Button
              variant="ghost" size="icon" className="lg:hidden shrink-0"
              onClick={() => setMobileNav(true)} aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
            <Button
              variant="ghost" size="icon" className="hidden lg:inline-flex shrink-0"
              onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="size-4.5" /> : <PanelLeftClose className="size-4.5" />}
            </Button>

            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-foreground leading-tight truncate">{meta.title}</h1>
              <p className="hidden sm:block text-xs text-muted-foreground leading-tight truncate">{meta.subtitle}</p>
            </div>

            {/* Global search */}
            <div className="hidden md:flex relative ml-auto w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (section !== 'verification' && e.target.value) navigate('verification');
                }}
                placeholder="Search PGs..."
                className="pl-8 h-9 bg-muted/50 border-transparent focus-visible:bg-background"
                aria-label="Search PGs by name or address"
              />
            </div>

            {/* Live status — reflects the Auto toggle so the switch has a
                visible effect (live pulse vs. paused) */}
            <div className="ml-auto md:ml-0 flex items-center gap-2 sm:gap-3 shrink-0">
              <div
                className={cn('hidden sm:flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 transition-colors', !autoRefresh && 'opacity-70')}
                title={autoRefresh ? 'Live — refreshing every 20 seconds' : 'Auto-refresh paused — data updates only on refresh'}
              >
                {autoRefresh ? (
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                  </span>
                ) : (
                  <Clock className="size-3 text-muted-foreground" />
                )}
                <span className="text-xs font-medium text-foreground">{autoRefresh ? 'Live' : 'Paused'}</span>
                <span className="text-[10px] text-muted-foreground">{autoRefresh ? `updated ${updatedAgo}` : 'auto-off'}</span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5" title={autoRefresh ? 'Auto-refresh is ON — click to pause' : 'Auto-refresh is OFF — click to resume live updates'}>
                <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} aria-label="Toggle auto refresh" />
                <span className="text-[11px] text-muted-foreground font-medium">Auto</span>
              </div>

              <Button variant="outline" size="icon" className="size-8" onClick={handleRefresh} aria-label="Refresh data">
                <RefreshCw className={cn('size-3.5', (isFetching || isLoading) && 'animate-spin')} />
              </Button>

              {/* Notifications — same live bell as the main app; clicks route
                  inside the admin OS instead of switching app views */}
              <NotificationsPanel onAdminNavigate={navigate} />

              {/* Account menu — the OS-level user control (logout lives here,
                  NOT in a duplicated public header above the dashboard) */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex items-center gap-2 pl-1 pr-1 sm:pr-2 border-l cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                    aria-label="Account menu"
                  >
                    <div className="size-8 rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {(currentUser?.name || 'A').charAt(0).toUpperCase()}
                    </div>
                    <div className="hidden xl:block leading-tight text-left">
                      <p className="text-xs font-semibold text-foreground truncate max-w-28">{currentUser?.name || 'Admin'}</p>
                      <p className="text-[10px] text-muted-foreground">Founder access</p>
                    </div>
                    <ChevronDown className="hidden sm:block size-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={8} className="w-60">
                  <DropdownMenuLabel className="py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {(currentUser?.name || 'A').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{currentUser?.name || 'Admin'}</p>
                        <p className="text-[11px] text-muted-foreground truncate font-normal">{currentUser?.email || 'admin@stayease.in'}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="mt-2 border-brand-teal/40 text-brand-teal bg-brand-teal/5 text-[10px] font-medium">
                      Founder access
                    </Badge>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <p className="px-2 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Go to</p>
                  <DropdownMenuItem onClick={() => navigate('overview')} className="gap-2">
                    <LayoutDashboard className="size-4" />Mission Control
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('verification')} className="gap-2">
                    <BadgeCheck className="size-4" />PG Verification
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('hq')} className="gap-2">
                    <Building2 className="size-4" />Company HQ
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('ai-team')} className="gap-2">
                    <Bot className="size-4" />AI Team
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('admins')} className="gap-2">
                    <UserCog className="size-4" />Admin Accounts
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('agents')} className="gap-2">
                    <KeyRound className="size-4" />AI Agents Access
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={logout}
                    className="gap-2 text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/40"
                  >
                    <LogOut className="size-4" />Log out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-3 sm:p-5 md:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {section === 'overview' && (
                <MissionControl
                  o={o} metrics={metrics} isLoading={isLoading}
                  onNavigate={navigate} onOpenDetail={openDetail}
                  pgFilter={pgFilter} setPgFilter={setPgFilter}
                />
              )}

              {section === 'verification' && (
                <PGVerification
                  pgs={o.pgs} isLoading={isLoading}
                  searchQuery={searchQuery} setSearchQuery={setSearchQuery}
                  pgFilter={pgFilter} setPgFilter={setPgFilter}
                  sortBy={sortBy} setSortBy={setSortBy}
                  mutation={pgMutation} onOpenDetail={openDetail}
                />
              )}

              {section === 'inbox' && <AdminInboxView />}
              {section === 'submissions' && <AdminSubmissionsView />}
              {section === 'ops' && <OpsHealthView />}
              {section === 'claims' && <ClaimApprovals />}
              {section === 'owner-approval' && <OwnerApproval />}
              {section === 'hq' && <HQConsole />}
              {section === 'ai-team' && <AgentTeamHub />}
              {section === 'report' && <ProjectReportView />}
              {section === 'admins' && <AdminAccountsView />}
              {section === 'agents' && <AgentAccessView />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Sticky footer — always pinned to viewport bottom */}
        <footer className="mt-auto border-t bg-card/60">
          <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>StayEg Company OS v1.2 · BizMeals Management Solution</span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-emerald-500 inline-block" />
              {o.health?.status === 'ok' ? `API ${o.health.version || ''} operational` : 'API status unknown'}
            </span>
          </div>
        </footer>
      </div>

      {/* ── PG Detail Dialog ── */}
      <PgDetailDialog
        pg={detailPG} open={detailOpen} setOpen={(v) => { setDetailOpen(v); if (!v) setDetailPG(null); }}
        mutation={pgMutation}
      />
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Mission Control (overview)
// ────────────────────────────────────────────────────────────

function MissionControl({ o, metrics, isLoading, onNavigate, onOpenDetail, pgFilter, setPgFilter }: {
  o: OverviewData;
  metrics: { pendingPGs: number; approvedPGs: number; rejectedPGs: number; ownerCount: number; tenantCount: number; adminCount: number; claimsSubmitted: number; pendingOwners: number; openTickets: number; attentionTotal: number };
  isLoading: boolean;
  onNavigate: (k: SectionKey) => void;
  onOpenDetail: (pg: PgRow) => void;
  pgFilter: string;
  setPgFilter: (v: string) => void;
}) {
  const pgMutation = usePgModeration();
  const ownerMutation = useOwnerApprovalAction();
  const claimMutation = useClaimAction();
  const [inboxTab, setInboxTab] = useState<'pg' | 'owner' | 'claim'>('pg');

  const pendingPgRows = useMemo(() => o.pgs.filter((p) => p.status === 'PENDING'), [o.pgs]);
  const submittedClaims = useMemo(() => o.claims.filter((c) => c.status === 'SUBMITTED'), [o.claims]);

  const signals: Signal[] = useMemo(() => {
    const list: Signal[] = [];
    for (const pg of pendingPgRows.slice(0, 3)) {
      list.push({ icon: Building2, tone: TONES.teal, text: `New PG submitted for review — ${pg.name}`, at: pg.createdAt || pg.created_at });
    }
    for (const c of submittedClaims.slice(0, 3)) {
      list.push({ icon: FileCheck, tone: TONES.sky, text: `Ownership claim on ${c.listing?.name || c.directoryName || 'a directory PG'}`, at: c.submittedAt });
    }
    for (const w of o.pendingOwners.slice(0, 3)) {
      list.push({ icon: UserCheck, tone: TONES.purple, text: `${w.name || 'A new owner'} applied for a PG Owner account`, at: w.created_at });
    }
    for (const t of o.tickets.filter((t) => t.status === 'OPEN').slice(0, 2)) {
      list.push({ icon: LifeBuoy, tone: TONES.orange, text: `Open ticket from ${t.tenantName || 'a tenant'} at ${t.pgName || 'a PG'}` });
    }
    return list.slice(0, 8);
  }, [pendingPgRows, submittedClaims, o.pendingOwners, o.tickets]);

  const kpis = [
    { label: 'Total PGs', value: String(o.pgs.length), icon: Building2, tone: TONES.teal, onClick: () => { setPgFilter('all'); onNavigate('verification'); }, action: 'View all' },
    { label: 'Pending Review', value: String(metrics.pendingPGs), icon: AlertTriangle, tone: TONES.amber, onClick: () => { setPgFilter('PENDING'); onNavigate('verification'); }, action: 'Review now' },
    { label: 'Active Owners', value: String(metrics.ownerCount), icon: Shield, tone: TONES.purple },
    { label: 'Tenants', value: String(metrics.tenantCount), icon: Users, tone: TONES.green },
    { label: 'Claims Queue', value: String(metrics.claimsSubmitted), icon: FileCheck, tone: TONES.sky, onClick: () => onNavigate('claims'), action: 'Open queue' },
    { label: 'Owner Signups', value: String(metrics.pendingOwners), icon: UserCheck, tone: TONES.rose, onClick: () => onNavigate('owner-approval'), action: 'Review' },
    { label: 'Support Tickets', value: String(metrics.openTickets), icon: LifeBuoy, tone: TONES.orange, onClick: () => onNavigate('hq'), action: 'Support desk' },
    { label: 'System', value: o.health?.status === 'ok' ? 'Operational' : 'Checking', icon: Activity, tone: o.health?.status === 'ok' ? TONES.green : TONES.amber },
  ];

  const inboxTabs = [
    { key: 'pg' as const, label: 'PG Listings', count: pendingPgRows.length },
    { key: 'owner' as const, label: 'Owner Signups', count: o.pendingOwners.length },
    { key: 'claim' as const, label: 'PG Claims', count: submittedClaims.length },
  ];

  const busy = pgMutation.isPending || ownerMutation.isPending || claimMutation.isPending;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Attention banner */}
      <AnimatePresence>
        {metrics.attentionTotal > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
            className="rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/20 dark:border-amber-900/40 px-4 py-3 flex items-center gap-3"
          >
            <div className="size-9 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
              <Zap className="size-4.5 text-amber-600" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {metrics.attentionTotal} item{metrics.attentionTotal === 1 ? '' : 's'} need your attention
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {metrics.pendingPGs} PG listing{metrics.pendingPGs === 1 ? '' : 's'} · {metrics.pendingOwners} owner signup{metrics.pendingOwners === 1 ? '' : 's'} · {metrics.claimsSubmitted} claim{metrics.claimsSubmitted === 1 ? '' : 's'} · {metrics.openTickets} ticket{metrics.openTickets === 1 ? '' : 's'}
              </p>
            </div>
            <Button size="sm" variant="outline" className="shrink-0 border-amber-300 text-amber-700 hover:bg-amber-100 dark:text-amber-400" onClick={() => document.getElementById('approval-inbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <Inbox className="size-3.5 mr-1" /> Open inbox
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* KPI grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k, idx) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(idx * 0.04, 0.3), duration: 0.25 }}
          >
            <button
              onClick={k.onClick}
              disabled={!k.onClick}
              className={cn(
                'w-full text-left rounded-xl border bg-card p-4 transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40',
                k.onClick ? 'hover:shadow-md hover:border-brand-teal/40 cursor-pointer' : 'cursor-default',
              )}
              aria-label={`${k.label}: ${k.value}${k.onClick ? ', open ' + k.action : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground truncate">{k.label}</p>
                  {isLoading ? (
                    <div className="h-7 w-14 mt-1 rounded bg-muted animate-pulse" />
                  ) : (
                    <p className={cn('font-bold text-foreground tabular-nums', k.value.length > 7 ? 'text-lg mt-1.5' : 'text-2xl mt-0.5')}>{k.value}</p>
                  )}
                  {k.action && (
                    <span className="mt-1.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand-teal">
                      {k.action} <ArrowUpRight className="size-3" />
                    </span>
                  )}
                </div>
                <div className={cn('p-2 rounded-lg shrink-0', k.tone)}>
                  <k.icon className="size-4.5" />
                </div>
              </div>
            </button>
          </motion.div>
        ))}
      </div>

      {/* Inbox + signals */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Approval Inbox */}
        <Card className="lg:col-span-2" id="approval-inbox">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Inbox className="size-4 text-brand-teal" /> Approval Inbox
              </span>
              <Badge variant="outline" className="text-[10px] font-medium">
                one queue for everything
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {/* Chips */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {inboxTabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setInboxTab(t.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
                    inboxTab === t.key
                      ? 'bg-brand-teal text-white shadow-sm'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={inboxTab === t.key}
                >
                  {t.label}
                  <span className={cn(
                    'inline-flex items-center justify-center min-w-5 h-4.5 px-1 rounded-full text-[10px] font-bold',
                    inboxTab === t.key ? 'bg-white/25 text-white' : 'bg-background text-muted-foreground',
                  )}>
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Items */}
            <div className="max-h-[420px] overflow-y-auto hq-scroll -mx-1 px-1 space-y-2">
              {isLoading ? (
                <div className="space-y-2 py-2">
                  {[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />)}
                </div>
              ) : (
                <>
                  {inboxTab === 'pg' && (
                    pendingPgRows.length === 0 ? <InboxEmpty label="No PGs waiting for review" /> : (
                      pendingPgRows.map((pg) => (
                        <div key={pg.id} className="flex items-center gap-3 rounded-lg border bg-background p-3 hover:border-brand-teal/40 transition-colors">
                          <div className="size-10 rounded-lg bg-brand-teal/10 flex items-center justify-center shrink-0">
                            <Building2 className="size-5 text-brand-teal" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground truncate">{pg.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {pg.address || pg.city || 'Location not set'} · {genderLabel(pg.gender)} · ₹{(pg.price ?? 0).toLocaleString('en-IN')}/mo
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button size="icon" variant="ghost" className="size-8" onClick={() => onOpenDetail(pg)} aria-label={`View details of ${pg.name}`}>
                              <Eye className="size-3.5" />
                            </Button>
                            <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={busy} onClick={() => pgMutation.mutate({ id: pg.id, status: 'APPROVED', isVerified: true })}>
                              <Check className="size-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="destructive" className="h-8" disabled={busy} onClick={() => pgMutation.mutate({ id: pg.id, status: 'REJECTED', isVerified: false })}>
                              <X className="size-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )
                  )}

                  {inboxTab === 'owner' && (
                    o.pendingOwners.length === 0 ? <InboxEmpty label="No owner signups waiting" /> : (
                      o.pendingOwners.map((w) => (
                        <div key={w.id} className="flex items-center gap-3 rounded-lg border bg-background p-3 hover:border-brand-teal/40 transition-colors">
                          <div className="size-10 rounded-full bg-purple-500/10 flex items-center justify-center shrink-0 font-bold text-purple-600 text-sm">
                            {(w.name || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground truncate">{w.name || 'New owner'}</p>
                            <p className="text-xs text-muted-foreground truncate">{w.email || '—'}{w.phone ? ` · ${w.phone}` : ''}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="hidden sm:block text-[10px] text-muted-foreground mr-1">{timeAgo(w.created_at)}</span>
                            <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={busy} onClick={() => ownerMutation.mutate({ userId: w.id, action: 'approve' })}>
                              <Check className="size-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="destructive" className="h-8" disabled={busy} onClick={() => ownerMutation.mutate({ userId: w.id, action: 'reject' })}>
                              <X className="size-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )
                  )}

                  {inboxTab === 'claim' && (
                    submittedClaims.length === 0 ? <InboxEmpty label="No claims waiting" /> : (
                      submittedClaims.map((c) => (
                        <div key={c.id} className="flex items-center gap-3 rounded-lg border bg-background p-3 hover:border-brand-teal/40 transition-colors">
                          <div className="size-10 rounded-lg bg-sky-500/10 flex items-center justify-center shrink-0">
                            <FileCheck className="size-5 text-sky-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {c.ownerName || 'Owner'} → {c.listing?.name || c.directoryName || 'a directory PG'}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              Role: {c.claimRole || 'OWNER'} · {c.phone || 'No phone'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="hidden sm:block text-[10px] text-muted-foreground mr-1">{timeAgo(c.submittedAt)}</span>
                            <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={busy} onClick={() => claimMutation.mutate({ claimId: c.id, action: 'approve' })}>
                              <Check className="size-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="destructive" className="h-8" disabled={busy} onClick={() => claimMutation.mutate({ claimId: c.id, action: 'reject' })}>
                              <X className="size-3.5 mr-1" /> Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right column: Live signals + health */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Radio className="size-4 text-brand-teal" /> Live Signals
                <span className="ml-auto relative flex size-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-64 overflow-y-auto hq-scroll space-y-2.5 pr-1">
                {isLoading ? (
                  <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />)}</div>
                ) : signals.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">All quiet — no new platform events.</p>
                ) : (
                  signals.map((s, i) => (
                    <motion.div
                      key={`${s.text}-${i}`}
                      initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className="flex items-start gap-2.5"
                    >
                      <div className={cn('p-1.5 rounded-md shrink-0', s.tone)}>
                        <s.icon className="size-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-foreground leading-snug">{s.text}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{timeAgo(s.at)}</p>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="size-4 text-brand-teal" /> Platform Health
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-2.5">
              <HealthRow label="API status" value={o.health?.status === 'ok' ? 'Operational' : 'Unknown'} ok={o.health?.status === 'ok'} />
              <HealthRow label="Version" value={o.health?.version || '1.2.0'} />
              <HealthRow label="Environment" value={o.health?.environment || '—'} />
              <Separator />
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="Approved" value={metrics.approvedPGs} />
                <MiniStat label="Rejected" value={metrics.rejectedPGs} />
                <MiniStat label="Admins" value={metrics.adminCount} />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-foreground">Ticket load</p>
                  <p className="text-[10px] text-muted-foreground">{o.ticketStats.unassigned} unassigned · {o.ticketStats.resolved} resolved</p>
                </div>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onNavigate('hq')}>
                  Support desk <ChevronRight className="size-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick actions strip */}
      <div className="grid sm:grid-cols-3 gap-3">
        <QuickAction icon={BadgeCheck} tone={TONES.teal} title="Verify new PGs" desc="Review pending listings before they go live" onClick={() => { setPgFilter('PENDING'); onNavigate('verification'); }} />
        <QuickAction icon={Building2} tone={TONES.purple} title="Open Company HQ" desc="CRM, projects, HR, payroll and support" onClick={() => onNavigate('hq')} />
        <QuickAction icon={Bot} tone={TONES.green} title="Talk to the AI Team" desc="Expert agents on duty 24/7 — meetings and chat" onClick={() => onNavigate('ai-team')} />
      </div>
    </div>
  );
}

function InboxEmpty({ label }: { label: string }) {
  return (
    <div className="py-10 text-center">
      <div className="size-12 rounded-xl bg-muted mx-auto mb-2 flex items-center justify-center">
        <Check className="size-5 text-emerald-500" />
      </div>
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground mt-0.5">Queue is clear — nice work.</p>
    </div>
  );
}

function HealthRow({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-semibold flex items-center gap-1.5', ok === undefined ? 'text-foreground' : ok ? 'text-emerald-600' : 'text-amber-600')}>
        {ok !== undefined && <span className={cn('size-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-amber-500')} />}
        {value}
      </span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/60 px-2 py-2 text-center">
      <p className="text-sm font-bold text-foreground tabular-nums">{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

function QuickAction({ icon: Icon, tone, title, desc, onClick }: {
  icon: typeof Building2; tone: string; title: string; desc: string; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group text-left rounded-xl border bg-card p-4 transition-all hover:shadow-md hover:border-brand-teal/40 outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
    >
      <div className="flex items-center gap-3">
        <div className={cn('p-2.5 rounded-lg', tone)}>
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground flex items-center gap-1">
            {title} <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-brand-teal transition-colors" />
          </p>
          <p className="text-xs text-muted-foreground truncate">{desc}</p>
        </div>
      </div>
    </button>
  );
}

// ────────────────────────────────────────────────────────────
// PG Verification module
// ────────────────────────────────────────────────────────────

function PGVerification({ pgs, isLoading, searchQuery, setSearchQuery, pgFilter, setPgFilter, sortBy, setSortBy, mutation, onOpenDetail }: {
  pgs: PgRow[];
  isLoading: boolean;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  pgFilter: string;
  setPgFilter: (v: string) => void;
  sortBy: string;
  setSortBy: (v: string) => void;
  mutation: ReturnType<typeof usePgModeration>;
  onOpenDetail: (pg: PgRow) => void;
}) {
  const counts = useMemo(() => ({
    all: pgs.length,
    PENDING: pgs.filter((p) => p.status === 'PENDING').length,
    APPROVED: pgs.filter((p) => p.status === 'APPROVED').length,
    REJECTED: pgs.filter((p) => p.status === 'REJECTED').length,
  }), [pgs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = pgs.filter((pg) => {
      if (pgFilter !== 'all' && pg.status !== pgFilter) return false;
      if (q) {
        const name = (pg.name || '').toLowerCase();
        const address = (pg.address || '').toLowerCase();
        const city = (pg.city || '').toLowerCase();
        if (!name.includes(q) && !address.includes(q) && !city.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'name': return (a.name || '').localeCompare(b.name || '');
        case 'price-desc': return (b.price ?? 0) - (a.price ?? 0);
        case 'price-asc': return (a.price ?? 0) - (b.price ?? 0);
        case 'rating': return (b.rating ?? 0) - (a.rating ?? 0);
        case 'oldest': return pgTime(a) - pgTime(b);
        default: return pgTime(b) - pgTime(a);
      }
    });
  }, [pgs, pgFilter, searchQuery, sortBy]);

  const chips: { key: string; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
  ];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card>
        <CardContent className="p-3 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, address or city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                aria-label="Search PGs"
              />
            </div>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full sm:w-52" aria-label="Sort PGs">
                <ArrowUpDown className="size-3.5 mr-1 text-muted-foreground" />
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="name">Name A-Z</SelectItem>
                <SelectItem value="price-desc">Price: High to Low</SelectItem>
                <SelectItem value="price-asc">Price: Low to High</SelectItem>
                <SelectItem value="rating">Highest rating</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Status chips */}
          <div className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <button
                key={c.key}
                onClick={() => setPgFilter(c.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
                  pgFilter === c.key
                    ? 'bg-brand-teal text-white shadow-sm'
                    : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={pgFilter === c.key}
              >
                {c.label}
                <span className={cn(
                  'inline-flex items-center justify-center min-w-5 h-4.5 px-1 rounded-full text-[10px] font-bold tabular-nums',
                  pgFilter === c.key ? 'bg-white/25 text-white' : 'bg-background text-muted-foreground',
                )}>
                  {counts[c.key as keyof typeof counts]}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span className="flex items-center gap-2">
              <BadgeCheck className="size-4 text-brand-teal" /> Listings
            </span>
            <Badge variant="outline" className="text-xs tabular-nums">{filtered.length} of {pgs.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">{[...Array(6)].map((_, i) => <div key={i} className="h-14 bg-muted rounded animate-pulse" />)}</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <Building2 className="size-10 mx-auto mb-2 opacity-50" />
              <p className="font-medium">No PGs found</p>
              <p className="text-xs mt-1">Try clearing the search or switching the status filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto hq-scroll">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PG</TableHead>
                    <TableHead className="hidden md:table-cell">Location</TableHead>
                    <TableHead className="hidden lg:table-cell">Owner</TableHead>
                    <TableHead>Gender</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead className="hidden sm:table-cell">Rating</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((pg) => (
                    <TableRow key={pg.id} className="hover:bg-muted/60">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="size-9 rounded-lg bg-brand-teal/10 text-brand-teal flex items-center justify-center font-bold text-xs shrink-0">
                            {(pg.name || 'P').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate max-w-44">{pg.name}</p>
                            <p className="text-xs text-muted-foreground md:hidden truncate max-w-40">{pg.address}</p>
                            <p className="text-[10px] text-muted-foreground hidden md:block">{timeAgo(pg.createdAt || pg.created_at)}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <MapPin className="size-3 shrink-0" />
                          <span className="truncate max-w-44">{pg.address || pg.city || '—'}</span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground max-w-32 truncate">
                        {pg.owner?.name || '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{genderLabel(pg.gender)}</Badge>
                      </TableCell>
                      <TableCell className="font-semibold text-sm tabular-nums">₹{(pg.price ?? 0).toLocaleString('en-IN')}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <div className="flex items-center gap-1 text-sm">
                          <Star className="size-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-medium tabular-nums">{pg.rating ?? '—'}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={cn(statusColor(pg.status), 'text-xs')}>{statusLabel(pg.status)}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center gap-1 justify-end">
                          <Button size="icon" variant="ghost" className="size-8" onClick={() => onOpenDetail(pg)} aria-label={`View ${pg.name}`}>
                            <Eye className="size-3.5" />
                          </Button>
                          {pg.status === 'PENDING' && (
                            <>
                              <Button
                                size="icon" className="size-8 bg-emerald-600 hover:bg-emerald-700 text-white"
                                onClick={() => mutation.mutate({ id: pg.id, status: 'APPROVED', isVerified: true })}
                                disabled={mutation.isPending}
                                title="Approve listing"
                                aria-label={`Approve ${pg.name}`}
                              >
                                <Check className="size-3.5" />
                              </Button>
                              <Button
                                size="icon" variant="destructive" className="size-8"
                                onClick={() => mutation.mutate({ id: pg.id, status: 'REJECTED', isVerified: false })}
                                disabled={mutation.isPending}
                                title="Reject listing"
                                aria-label={`Reject ${pg.name}`}
                              >
                                <X className="size-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// PG Detail dialog
// ────────────────────────────────────────────────────────────

function PgDetailDialog({ pg, open, setOpen, mutation }: {
  pg: PgRow | null;
  open: boolean;
  setOpen: (v: boolean) => void;
  mutation: ReturnType<typeof usePgModeration>;
}) {
  if (!pg) return null;
  const imgs = Array.isArray(pg.images)
    ? pg.images
    : typeof pg.images === 'string'
      ? pg.images.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto hq-scroll" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            PG Details
            {(pg.isVerified || pg.is_verified) && <BadgeCheck className="size-5 text-emerald-500" />}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {imgs.length > 0 && (
            <div className="rounded-xl overflow-hidden">
              <img src={imgs[0]} alt={pg.name} className="w-full h-48 object-cover" />
            </div>
          )}
          <div>
            <h3 className="text-xl font-bold text-foreground">{pg.name}</h3>
            <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
              <MapPin className="size-3.5" /> {pg.address}{pg.city ? `, ${pg.city}` : ''}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Rating</p>
              <div className="flex items-center gap-1 mt-1">
                <Star className="size-4 fill-amber-400 text-amber-400" />
                <span className="font-semibold">{pg.rating ?? '—'}</span>
                <span className="text-xs text-muted-foreground">({pg.totalReviews ?? 0} reviews)</span>
              </div>
            </div>
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Price</p>
              <p className="font-semibold mt-1 tabular-nums">₹{(pg.price ?? 0).toLocaleString('en-IN')}/mo</p>
            </div>
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Gender</p>
              <p className="font-semibold mt-1">{genderLabel(pg.gender)}</p>
            </div>
            <div className="bg-muted rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Status</p>
              <Badge className={cn(statusColor(pg.status), 'text-xs mt-1')}>{statusLabel(pg.status)}</Badge>
            </div>
          </div>
          {pg.description && (
            <div>
              <p className="text-sm font-medium text-foreground mb-1">Description</p>
              <p className="text-sm text-muted-foreground">{pg.description}</p>
            </div>
          )}
          {pg.amenities && pg.amenities.length > 0 && (
            <div>
              <p className="text-sm font-medium text-foreground mb-2">Amenities</p>
              <div className="flex flex-wrap gap-1.5">
                {pg.amenities.map((a) => (
                  <Badge key={a} variant="outline" className="text-xs">{a}</Badge>
                ))}
              </div>
            </div>
          )}
          <Separator />
          <div>
            <p className="text-sm font-medium text-foreground mb-1">Owner</p>
            <p className="text-sm text-muted-foreground">{pg.owner?.name || 'N/A'}</p>
          </div>
          {pg.rooms && pg.rooms.length > 0 && (
            <div>
              <p className="text-sm font-medium text-foreground mb-1">Rooms</p>
              <p className="text-sm text-muted-foreground">
                {pg.rooms.length} rooms, {pg.rooms.reduce((s, r) => s + (r.beds?.length || 0), 0)} total beds
              </p>
            </div>
          )}
          {pg.status === 'PENDING' && (
            <div className="flex gap-3 pt-2">
              <Button
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => mutation.mutate({ id: pg.id, status: 'APPROVED', isVerified: true }, { onSuccess: () => setOpen(false) })}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
                Approve PG
              </Button>
              <Button
                variant="destructive" className="flex-1"
                onClick={() => mutation.mutate({ id: pg.id, status: 'REJECTED', isVerified: false }, { onSuccess: () => setOpen(false) })}
                disabled={mutation.isPending}
              >
                <X className="size-4 mr-2" /> Reject
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
