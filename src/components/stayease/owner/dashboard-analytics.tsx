'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, type Variants } from 'framer-motion';
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BedDouble, BellRing,
  BookOpen, Building2, CalendarDays, ChevronRight, Clock, CreditCard, Crown,
  IndianRupee, Loader2, MessageSquare, Phone, QrCode, Send, Sparkles, Star, Timer, TrendingUp, UserCog, UserPlus, Users, Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { computeSla } from '@/lib/sla';
import LockedFeatureCard from '@/components/stayease/locked-feature';
import { locksForSurface } from '@/lib/feature-locks';

const toWaPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
};

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

/** Compact axis label for chart bars — derived from real values only. */
const formatShortCurrency = (amount: number) => {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return `₹${Math.round(amount)}`;
};

/* ------------------------------------------------------------------
   Motion — one gentle stagger for the whole page, subtle card items.
   ------------------------------------------------------------------ */
const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.02 } },
};

const sectionItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

const cardItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
};

/* Donut ring geometry for the hero occupancy visualization. */
const OCCUPANCY_RING_R = 26;
const OCCUPANCY_RING_CIRCUMFERENCE = 2 * Math.PI * OCCUPANCY_RING_R;

interface StatItem {
  title: string;
  value: string | number;
  icon: LucideIcon;
  tile: string;
  accentText: string;
  trend: string | null;
  trendTone: 'up' | 'down' | 'warn' | 'info';
  spark?: number[];
}

const TREND_CHIP_CLASSES: Record<string, string> = {
  up: 'bg-emerald-50 text-emerald-700',
  down: 'bg-red-50 text-red-600',
  warn: 'bg-amber-50 text-amber-700',
  info: 'bg-brand-teal/10 text-brand-teal',
};

interface QuickAction {
  label: string;
  icon: LucideIcon;
  gradient: string;
  run: () => void;
}

interface DashNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

/** Tiny sparkline-style accent for stat cards. Uses real data when provided. */
function AccentBars({ points, className }: { points?: number[]; className?: string }) {
  const bars = (() => {
    if (!points || points.length === 0) return [8, 12, 9, 15, 11, 16];
    const max = Math.max(...points, 1);
    return points.slice(-6).map((p) => Math.max(3, Math.round((p / max) * 16)));
  })();
  return (
    <div className={`flex items-end gap-[3px] ${className || ''}`} aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={i}
          className="w-1 rounded-full bg-current"
          style={{ height: `${h}px`, opacity: 0.3 + (i / Math.max(bars.length - 1, 1)) * 0.45 }}
        />
      ))}
    </div>
  );
}

export default function OwnerDashboard() {
  const { setCurrentView, currentUser, setAIChatOpen, setSelectedTenantId } = useAppStore();
  const [showBenefits, setShowBenefits] = useState(false);
  const [fbRating, setFbRating] = useState<number>(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbCategory, setFbCategory] = useState<'GENERAL' | 'FEATURE_REQUEST' | 'UX_DESIGN' | 'BUG'>('GENERAL');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbSubmitted, setFbSubmitted] = useState(false);

  const ownerId = currentUser?.id;

  const { data: analytics, isLoading: analyticsLoading, isError, refetch } = useQuery({
    queryKey: ['owner-analytics', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/analytics?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch analytics');
      return res.json();
    },
    enabled: !!ownerId,
    refetchInterval: 30000,
  });

  const { data: ownerPGs, isLoading: pgsLoading } = useQuery({
    queryKey: ['owner-pgs', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
  });

  const ownerPgIds = useMemo(() => ownerPGs?.map((p: { id: string }) => p.id) || [], [ownerPGs]);

  const { data: complaints } = useQuery({
    queryKey: ['owner-complaints', ownerPgIds],
    queryFn: async () => {
      if (ownerPgIds.length === 0) return [];
      const results = await Promise.all(
        ownerPgIds.map((id: string) => authFetch(`/api/complaints?pgId=${id}`).then(r => r.json()).catch(() => []))
      );
      return results.flat();
    },
    enabled: ownerPgIds.length > 0,
  });

  /* Owner notifications — recorded events (tenant joined, rent paid, approvals) */
  const { data: notifData } = useQuery({
    queryKey: ['owner-dash-notifications', ownerId],
    queryFn: async () => {
      const res = await authFetch('/api/notifications');
      if (!res.ok) throw new Error('Failed to fetch notifications');
      return res.json() as Promise<{ notifications: DashNotification[]; unread_count: number }>;
    },
    enabled: !!ownerId,
    refetchInterval: 30000,
  });

  const openComplaints = complaints?.filter(
    (c: { status: string }) => c.status === 'OPEN' || c.status === 'IN_PROGRESS'
  ).length || 0;

  /* Money Health + Action Hub inputs (same SLA math as the complaints API). */
  const pendingApprovals = analytics?.pendingApprovals || 0;
  const slaBreachedCount = useMemo(
    () =>
      (complaints || []).filter((c: { status: string; priority: string; created_at?: string }) => {
        if (c.status !== 'OPEN' && c.status !== 'IN_PROGRESS') return false;
        return computeSla({ createdAt: c.created_at || '', priority: c.priority, status: c.status }).breached;
      }).length,
    [complaints]
  );

  const isLoading = analyticsLoading || pgsLoading;
  const noPGs = Array.isArray(ownerPGs) && ownerPGs.length === 0;

  const rentDue = analytics?.rentDue || [];
  const recentActivity = analytics?.recentActivity || [];
  const attentionCount = rentDue.length + openComplaints + pendingApprovals; // SLA-breached are a subset of open complaints — count them once

  /* Notification strip — the owner must SEE what was recorded, not hunt for it */
  const ownerNotifications = useMemo(() => (notifData?.notifications || []).slice(0, 3), [notifData]);
  const unreadNotifications = notifData?.unread_count || 0;
  const notifTimeLabel = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ago`;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };
  const notifTone = (type: string) =>
    type === 'SUCCESS' ? 'border-emerald-200 bg-emerald-100 text-emerald-600'
    : type === 'WARNING' ? 'border-amber-200 bg-amber-100 text-amber-600'
    : type === 'ERROR' ? 'border-red-200 bg-red-100 text-red-600'
    : 'border-sky-200 bg-sky-100 text-sky-600';

  /* Money Health — collection rate vs expected rent and dues aging. */
  const collectedThisMonth = analytics?.collectedThisMonth || 0;
  const expectedMonthly = analytics?.expectedMonthly || 0;
  const collectionRate = Math.min(100, Math.max(0, Math.round(analytics?.collectionRate || 0)));
  const hasRentExpected = expectedMonthly > 0;
  const rateDisplay = hasRentExpected ? `${collectionRate}%` : '—';
  const duesAging = analytics?.duesAging || { upcoming: { count: 0, amount: 0 }, days1_15: { count: 0, amount: 0 }, days16_30: { count: 0, amount: 0 }, days31plus: { count: 0, amount: 0 }, overdueCount: 0, overdueAmount: 0 };
  const agingChips: Array<{ label: string; bucket: { count: number; amount: number }; tone: string }> = [
    { label: '1-15 days', bucket: duesAging.days1_15, tone: 'border-amber-200 bg-amber-50 text-amber-700' },
    { label: '16-30 days', bucket: duesAging.days16_30, tone: 'border-orange-200 bg-orange-50 text-orange-700' },
    { label: '30+ days', bucket: duesAging.days31plus, tone: 'border-red-200 bg-red-50 text-red-700' },
  ];

  /* Hero copy — warm greeting based on the time of day. */
  const ownerFirstName = (currentUser?.name || 'Owner').trim().split(/\s+/)[0];
  const ownerInitial = ownerFirstName.charAt(0).toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  /* Occupancy donut — driven by real analytics only. */
  const occupancyRate = Math.min(100, Math.max(0, Math.round(analytics?.occupancyRate || 0)));
  const occupancyRingOffset = OCCUPANCY_RING_CIRCUMFERENCE * (1 - occupancyRate / 100);
  const availableBeds = Math.max(0, Number(analytics?.availableBeds ?? ((analytics?.totalBeds || 0) - (analytics?.occupiedBeds || 0))));
  const hasUnpublishedWithBeds = useMemo(() => {
    if (!Array.isArray(ownerPGs)) return false;
    return ownerPGs.some((pg: { is_published?: boolean; isPublished?: boolean; rooms?: { beds?: { status: string }[] }[] }) => {
      const pub = pg.isPublished === true || pg.is_published === true;
      const open = (pg.rooms || []).reduce((s, r) => s + (r.beds?.filter((b) => b.status === 'AVAILABLE').length || 0), 0);
      return !pub && open > 0;
    });
  }, [ownerPGs]);

  const submitOwnerFeedback = async () => {
    const msg = fbMessage.trim();
    if (!msg) {
      toast.error('Please write a short note about your experience');
      return;
    }
    setFbSubmitting(true);
    try {
      const res = await authFetch('/api/app-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: fbCategory,
          rating: fbRating,
          message: msg,
          wantsUpdates: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send feedback');
      setFbSubmitted(true);
      setFbMessage('');
      toast.success('Thank you! Your feedback reached the StayEg team.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to send feedback');
    } finally {
      setFbSubmitting(false);
    }
  };

  const statCards = useMemo<StatItem[]>(() => {
    if (!analytics) return [];
    return [
      {
        title: 'Total PGs',
        value: analytics.totalPGs || ownerPGs?.length || 0,
        icon: Building2,
        tile: 'from-brand-deep to-brand-teal',
        accentText: 'text-brand-teal',
        trend: analytics.totalPGs > 1 ? '+active' : null,
        trendTone: 'info',
      },
      {
        title: 'Total Beds',
        value: analytics.totalBeds || 0,
        icon: BedDouble,
        tile: 'from-cyan-500 to-teal-500',
        accentText: 'text-teal-500',
        trend: null,
        trendTone: 'info',
      },
      {
        title: 'Occupied Beds',
        value: analytics.occupiedBeds || 0,
        icon: Users,
        tile: 'from-emerald-500 to-green-600',
        accentText: 'text-emerald-500',
        trend: analytics.occupancyRate > 80 ? 'High demand' : null,
        trendTone: 'up',
      },
      {
        title: 'Occupancy Rate',
        value: `${analytics.occupancyRate || 0}%`,
        icon: Activity,
        tile: 'from-violet-500 to-purple-500',
        accentText: 'text-violet-500',
        trend: (analytics.occupancyRate || 0) >= 90 ? 'Excellent' : null,
        trendTone: 'up',
      },
      {
        title: 'Monthly Revenue',
        value: formatCurrency(analytics.monthlyRevenue || 0),
        icon: IndianRupee,
        tile: 'from-gold-dark to-gold',
        accentText: 'text-gold-dark',
        trend: analytics.revenueTrend?.length ? (analytics.revenueTrend[analytics.revenueTrend.length - 1]?.revenue > (analytics.revenueTrend[analytics.revenueTrend.length - 2]?.revenue || 0) ? 'up' : 'down') : null,
        trendTone: analytics.revenueTrend?.length ? (analytics.revenueTrend[analytics.revenueTrend.length - 1]?.revenue > (analytics.revenueTrend[analytics.revenueTrend.length - 2]?.revenue || 0) ? 'up' : 'down') : 'info',
        spark: analytics.revenueTrend?.slice(-6).map((r: { revenue: number }) => r.revenue),
      },
      {
        title: 'Pending Payments',
        value: formatCurrency(analytics.pendingPayments || analytics.pendingAmount || 0),
        icon: CalendarDays,
        tile: 'from-amber-500 to-orange-500',
        accentText: 'text-amber-500',
        trend: (analytics.pendingPayments || analytics.pendingAmount || 0) > 0 ? 'Action needed' : null,
        trendTone: 'warn',
      },
      {
        title: 'Active Tenants',
        value: analytics.totalTenants || 0,
        icon: Users,
        tile: 'from-sky-500 to-blue-600',
        accentText: 'text-sky-500',
        trend: null,
        trendTone: 'info',
      },
      {
        title: 'Open Complaints',
        value: openComplaints,
        icon: AlertTriangle,
        tile: 'from-red-500 to-rose-500',
        accentText: 'text-red-500',
        trend: openComplaints > 0 ? 'Needs attention' : null,
        trendTone: 'warn',
      },
    ];
  }, [analytics, ownerPGs, openComplaints]);

  const quickActions: QuickAction[] = [
    { label: 'Add PG', icon: Building2, gradient: 'from-brand-deep to-brand-teal', run: () => setCurrentView('OWNER_PGS') },
    { label: 'QR Check-in', icon: QrCode, gradient: 'from-brand-deep to-brand-teal', run: () => setCurrentView('OWNER_QR') },
    { label: 'My Profile', icon: UserCog, gradient: 'from-brand-deep to-brand-teal', run: () => setCurrentView('OWNER_PROFILE') },
    { label: 'View Tenants', icon: Users, gradient: 'from-emerald-500 to-green-600', run: () => setCurrentView('OWNER_TENANTS') },
    { label: 'Rooms & Beds', icon: BedDouble, gradient: 'from-teal-500 to-cyan-500', run: () => setCurrentView('OWNER_ROOMS') },
    { label: 'Collect Rent', icon: CreditCard, gradient: 'from-amber-500 to-orange-500', run: () => setCurrentView('OWNER_RENT') },
    { label: 'Complaints', icon: MessageSquare, gradient: 'from-red-500 to-rose-500', run: () => setCurrentView('OWNER_COMPLAINTS') },
    { label: 'Vendors', icon: Phone, gradient: 'from-violet-500 to-purple-500', run: () => setCurrentView('OWNER_VENDORS') },
    {
      label: 'User Guide',
      icon: BookOpen,
      gradient: 'from-gold-dark to-gold',
      run: () => window.dispatchEvent(new CustomEvent('stayeg:show-owner-guide')),
    },
  ];

  const trendBars: Array<{ month: string; revenue: number }> = analytics?.revenueTrend?.slice(-6) || [];
  const maxRev = Math.max(...trendBars.map((r) => r.revenue), 1);

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-5 md:space-y-6" aria-busy="true" aria-label="Loading dashboard">
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-[104px] rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show" className="p-4 md:p-6 space-y-5 md:space-y-6">
      {/* Error Banner */}
      {isError && (
        <motion.div variants={sectionItem} role="alert">
          <div className="bg-destructive/10 border border-destructive/20 rounded-2xl p-4 flex items-center gap-3">
            <AlertTriangle className="size-5 text-destructive shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-destructive">Failed to load dashboard data</p>
              <p className="text-xs text-muted-foreground mt-0.5">Please check your connection and try again.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="shrink-0">Retry</Button>
          </div>
        </motion.div>
      )}

      {/* Hero greeting header */}
      <motion.section
        variants={sectionItem}
        aria-label="Dashboard overview"
        className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-deep via-brand-teal to-teal-600 text-white shadow-xl shadow-brand-teal/20"
      >
        {/* Decorative pattern — soft circles and waves */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 480 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <circle cx="430" cy="10" r="110" fill="#FFFFFF" opacity="0.07" />
          <circle cx="360" cy="210" r="70" fill="#FFFFFF" opacity="0.05" />
          <circle cx="30" cy="220" r="90" fill="#FFFFFF" opacity="0.04" />
          <path d="M0 170 Q 120 120 240 155 T 480 120" stroke="#FFFFFF" strokeWidth="1.5" fill="none" opacity="0.1" />
          <path d="M0 190 Q 140 140 260 175 T 480 140" stroke="#FFFFFF" strokeWidth="1" fill="none" opacity="0.07" />
        </svg>

        <div className="relative z-10 flex flex-col gap-5 p-5 sm:p-6 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="flex size-12 sm:size-14 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg sm:text-xl font-bold ring-2 ring-white/40"
              aria-hidden="true"
            >
              {ownerInitial}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/70">{todayLabel}</p>
              <h1 className="mt-0.5 truncate text-lg font-bold tracking-tight sm:text-xl md:text-2xl">
                {greeting}, {ownerFirstName}
              </h1>
              <p className="mt-1 text-xs text-white/75 sm:text-sm">Your PG business at a glance.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBenefits((v) => !v)}
                  aria-expanded={showBenefits}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  See what is included free
                </button>
                <button
                  type="button"
                  onClick={() => setAIChatOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  Ask StayEg AI
                </button>
              </div>
            </div>
          </div>

          {/* Occupancy donut — premium ring visualization */}
          {analytics && !noPGs && (
            <div className="flex w-fit items-center gap-3.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <div className="relative size-16 shrink-0">
                <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden="true">
                  <circle cx="32" cy="32" r={OCCUPANCY_RING_R} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
                  <motion.circle
                    cx="32"
                    cy="32"
                    r={OCCUPANCY_RING_R}
                    fill="none"
                    stroke="url(#occupancy-ring-gold)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={OCCUPANCY_RING_CIRCUMFERENCE}
                    initial={{ strokeDashoffset: OCCUPANCY_RING_CIRCUMFERENCE }}
                    animate={{ strokeDashoffset: occupancyRingOffset }}
                    transition={{ duration: 1, ease: 'easeOut', delay: 0.3 }}
                  />
                  <defs>
                    <linearGradient id="occupancy-ring-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FEF9E7" />
                      <stop offset="100%" stopColor="#C9A84C" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-bold">{occupancyRate}%</span>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/70">Occupancy</p>
                <p className="mt-0.5 text-xs text-white/85">{analytics.occupiedBeds || 0} of {analytics.totalBeds || 0} beds filled</p>
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Benefits Section (collapsible, toggled from the hero) */}
      {showBenefits && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
          <Card className="border-brand-teal/20 bg-gradient-to-r from-brand-teal/5 to-brand-deep/5">
            <CardContent className="p-5">
              <h3 className="font-semibold text-foreground mb-3">Why use StayEg for your PG?</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { icon: CreditCard, title: 'Track Rent Easily', desc: 'Auto reminders, digital payments' },
                  { icon: Clock, title: 'Save Time', desc: 'Manage everything from phone' },
                  { icon: Users, title: 'Get More Tenants', desc: 'Verified listing, QR onboarding' },
                  { icon: TrendingUp, title: 'All-in-One', desc: 'Beds, rent, complaints, staff' },
                ].map((b) => (
                  <div key={b.title} className="flex items-start gap-2 p-3 bg-background/60 rounded-lg">
                    <b.icon className="size-4 text-brand-teal mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-foreground">{b.title}</p>
                      <p className="text-[10px] text-muted-foreground">{b.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Onboarding empty state — no PGs listed yet */}
      {noPGs && (
        <motion.div variants={sectionItem}>
          <Card className="relative overflow-hidden border-2 border-dashed border-brand-teal/25 bg-gradient-to-br from-brand-teal/5 via-background to-brand-deep/5">
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox="0 0 400 260"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <circle cx="360" cy="30" r="80" fill="#1D4ED8" opacity="0.05" />
              <circle cx="40" cy="240" r="70" fill="#1D4ED8" opacity="0.04" />
            </svg>
            <CardContent className="relative z-10 p-8 sm:p-10 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal shadow-lg shadow-brand-teal/25">
                <Building2 className="size-8 text-white" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-lg sm:text-xl font-bold text-foreground tracking-tight">
                List your first PG in minutes — free forever
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Add your property, rooms and beds once. StayEg handles the listing, tenant onboarding via QR,
                rent tracking and complaints — at no cost for your first year.
              </p>
              <Button
                onClick={() => setCurrentView('OWNER_PGS')}
                className="mt-6 h-11 px-6 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold shadow-lg shadow-brand-teal/25"
              >
                <Building2 className="size-4 mr-1.5" aria-hidden="true" />
                List Your First PG
                <ArrowUpRight className="size-4 ml-1" aria-hidden="true" />
              </Button>
              <p className="mt-3 text-xs text-muted-foreground">Free forever plan · 1 year free for founding owners</p>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Notification strip — recorded events land here (always visible) */}
      {!noPGs && (
        <motion.div variants={sectionItem}>
          <Card className="overflow-hidden border-border/60">
            <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 sm:px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
                  <BellRing className="size-4 text-brand-teal" aria-hidden="true" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-card">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Notifications</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {unreadNotifications > 0 ? `${unreadNotifications} unread` : 'All caught up'}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 text-xs"
                onClick={() => setCurrentView('OWNER_NOTIFICATIONS')}
              >
                View all <ChevronRight className="size-3.5 ml-0.5" aria-hidden="true" />
              </Button>
            </div>
            {ownerNotifications.length === 0 ? (
              <div className="px-4 sm:px-5 py-4 text-xs text-muted-foreground">
                No notifications yet. When tenants join via QR, pay rent or raise issues, everything shows up here.
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {ownerNotifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setCurrentView('OWNER_NOTIFICATIONS')}
                    className="group flex w-full items-start gap-3 px-4 sm:px-5 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40"
                  >
                    <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border ${notifTone(n.type)}`} aria-hidden="true">
                      <BellRing className="size-3.5" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground truncate">{n.title}</span>
                        {!n.is_read && <span className="size-1.5 rounded-full bg-red-500 shrink-0" aria-label="unread" />}
                        <span className="text-[10px] text-muted-foreground shrink-0">{notifTimeLabel(n.created_at)}</span>
                      </span>
                      <span className="block text-xs text-muted-foreground line-clamp-2 mt-0.5">{n.message}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </motion.div>
      )}

      {/* Vacant Beds -> Go Live nudge */}
      {!noPGs && availableBeds > 0 && hasUnpublishedWithBeds && (
        <motion.div variants={sectionItem}>
          <Card className="border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-background to-teal-50/50">
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <BedDouble className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    You have {availableBeds} open bed{availableBeds === 1 ? '' : 's'} hidden from public search
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Add real photos and switch Publish ON in My PGs so Bangalore tenants can find and contact you.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => setCurrentView('OWNER_PGS')}
              >
                Publish Now <ArrowUpRight className="size-4 ml-1" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Action Hub — "what needs you today" */}
      {attentionCount > 0 && (
        <motion.div variants={sectionItem}>
          <Card className="overflow-hidden border-amber-200/70 shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-gradient-to-r from-amber-50/80 via-background to-red-50/60 px-4 sm:px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100">
                  <BellRing className="size-4 text-amber-600" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">What needs you today</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {attentionCount} {attentionCount === 1 ? 'item needs' : 'items need'} your action
                  </p>
                </div>
              </div>
              <Badge className="shrink-0 border border-amber-200 bg-amber-100 text-amber-700">{attentionCount}</Badge>
            </div>
            <div className="divide-y divide-border/70">
              {pendingApprovals > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentView('OWNER_TENANTS')}
                  className="group flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-100">
                    <UserPlus className="size-4.5 text-sky-600" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {pendingApprovals} {pendingApprovals === 1 ? 'tenant is' : 'tenants are'} waiting for approval
                    </span>
                    <span className="block text-xs text-muted-foreground truncate mt-0.5">Approve move-ins to fill beds faster</span>
                  </span>
                  <Badge variant="outline" className="shrink-0 border-sky-200 bg-sky-50 text-sky-700">{pendingApprovals}</Badge>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              )}
              {rentDue.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentView('OWNER_RENT')}
                  className="group flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100">
                    <CalendarDays className="size-4.5 text-amber-600" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {rentDue.length} rent due / overdue
                    </span>
                    <span className="block text-xs text-muted-foreground truncate mt-0.5">
                      {rentDue.slice(0, 2).map((r: { tenantName: string; amount: number }) => `${r.tenantName} (${formatCurrency(r.amount)})`).join(', ')}
                      {rentDue.length > 2 && ` +${rentDue.length - 2} more`}
                    </span>
                  </span>
                  <Badge variant="outline" className="shrink-0 border-amber-200 bg-amber-50 text-amber-700">{rentDue.length}</Badge>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              )}
              {slaBreachedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCurrentView('OWNER_COMPLAINTS')}
                  className="group flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-100">
                    <Timer className="size-4.5 text-red-600" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {slaBreachedCount} {slaBreachedCount === 1 ? 'complaint has' : 'complaints have'} crossed the SLA deadline
                    </span>
                    <span className="block text-xs text-muted-foreground truncate mt-0.5">Resolve these first — tenants are waiting too long</span>
                  </span>
                  <Badge variant="outline" className="shrink-0 border-red-200 bg-red-50 text-red-700">{slaBreachedCount}</Badge>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              )}
              {openComplaints > slaBreachedCount && (
                <button
                  type="button"
                  onClick={() => setCurrentView('OWNER_COMPLAINTS')}
                  className="group flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10">
                    <AlertTriangle className="size-4.5 text-destructive" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-foreground">
                      {openComplaints - slaBreachedCount} open {openComplaints - slaBreachedCount === 1 ? 'complaint' : 'complaints'} within SLA
                    </span>
                    <span className="block text-xs text-muted-foreground truncate mt-0.5">Requires your attention</span>
                  </span>
                  <Badge variant="outline" className="shrink-0 border-destructive/30 bg-destructive/5 text-destructive">{openComplaints - slaBreachedCount}</Badge>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </Card>
        </motion.div>
      )}

      {/* Money Health — the owner opens the dashboard for this: money, not lists */}
      {!noPGs && (
        <motion.div variants={sectionItem}>
          <Card className="overflow-hidden border-border/60">
            <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-gradient-to-r from-emerald-50/70 via-background to-amber-50/50 px-4 sm:px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-100">
                  <Wallet className="size-4 text-emerald-600" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Money Health</p>
                  <p className="text-xs text-muted-foreground truncate">This month&apos;s rent collections vs expected</p>
                </div>
              </div>
              {duesAging.overdueCount > 0 ? (
                <Badge className="shrink-0 border border-red-200 bg-red-100 text-red-700">{formatCurrency(duesAging.overdueAmount)} overdue</Badge>
              ) : (
                <Badge className="shrink-0 border border-emerald-200 bg-emerald-50 text-emerald-700">All on track</Badge>
              )}
            </div>
            <CardContent className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              {/* Collection rate */}
              <div className="space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">Collection rate</p>
                    <p className="text-2xl font-bold tracking-tight text-foreground">{rateDisplay}</p>
                  </div>
                  <p className="text-xs text-muted-foreground text-right">
                    {formatCurrency(collectedThisMonth)} collected<br />of {formatCurrency(expectedMonthly)} expected
                  </p>
                </div>
                <div className="h-2.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={hasRentExpected ? collectionRate : 0} aria-valuemin={0} aria-valuemax={100} aria-label="Collection rate">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: hasRentExpected ? `${collectionRate}%` : '0%' }}
                    transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
                    className={`h-full rounded-full ${collectionRate >= 80 ? 'bg-gradient-to-r from-emerald-500 to-green-500' : collectionRate >= 50 ? 'bg-gradient-to-r from-amber-400 to-amber-500' : 'bg-gradient-to-r from-red-400 to-red-500'}`}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Upcoming: {duesAging.upcoming.count} ({formatCurrency(duesAging.upcoming.amount)})</span>
                  <button
                    type="button"
                    onClick={() => setCurrentView('OWNER_RENT')}
                    className="inline-flex items-center gap-1 font-semibold text-brand-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40 rounded-sm"
                  >
                    Collect Rent <ChevronRight className="size-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
              {/* Dues aging — how badly overdue the money is */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-medium text-muted-foreground">Overdue dues aging</p>
                <div className="grid grid-cols-3 gap-2">
                  {agingChips.map((chip) => (
                    <div key={chip.label} className={`rounded-xl border px-2.5 py-2 text-center ${chip.bucket.count > 0 ? chip.tone : 'border-border/60 bg-muted/40 text-muted-foreground'}`}>
                      <p className="text-xs font-bold truncate">{formatCurrency(chip.bucket.amount)}</p>
                      <p className="text-[10px] mt-0.5">{chip.bucket.count} &middot; {chip.label}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Older dues first — long-pending rent is the hardest to collect.
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Metric Cards */}
      {!noPGs && statCards.length > 0 && (
        <motion.div variants={staggerContainer} className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {statCards.map((stat) => (
            <motion.div variants={cardItem} key={stat.title} className="h-full">
              <Card className="group h-full border-border/60 bg-card hover:border-brand-teal/25 hover:shadow-lg hover:shadow-brand-teal/5 hover:-translate-y-0.5 transition-all duration-300">
                <CardContent className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`bg-gradient-to-br ${stat.tile} p-2.5 rounded-xl text-white shadow-sm shrink-0`}>
                      <stat.icon className="size-4" aria-hidden="true" />
                    </span>
                    <AccentBars points={stat.spark} className={`${stat.accentText} mt-1.5`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground">{stat.title}</p>
                    <p className="text-lg sm:text-xl font-bold tracking-tight text-foreground mt-0.5 truncate">{stat.value}</p>
                    {stat.trend && (
                      <span className={`mt-1.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${TREND_CHIP_CLASSES[stat.trendTone]}`}>
                        {stat.trendTone === 'up' && <ArrowUpRight className="size-3" aria-hidden="true" />}
                        {stat.trendTone === 'down' && <ArrowDownRight className="size-3" aria-hidden="true" />}
                        {stat.trend}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Quick Actions */}
      <motion.div variants={staggerContainer} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {quickActions.map((action) => (
          <motion.button
            variants={cardItem}
            key={action.label}
            type="button"
            onClick={action.run}
            title={action.label}
            className="group flex flex-col items-center gap-2.5 rounded-2xl border border-border/60 bg-card p-4 text-center shadow-sm hover:border-brand-teal/30 hover:shadow-lg hover:shadow-brand-teal/10 hover:-translate-y-0.5 active:scale-95 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
          >
            <span className={`bg-gradient-to-br ${action.gradient} p-3 rounded-xl text-white shadow-md transition-transform duration-300 group-hover:scale-105`}>
              <action.icon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-foreground leading-tight">{action.label}</span>
          </motion.button>
        ))}
      </motion.div>

      {/* Revenue Trend + Recent Activity */}
      {!noPGs && (
        <motion.div variants={sectionItem} className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
          {/* Revenue Trend Mini Chart */}
          {trendBars.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-brand-teal/10">
                    <TrendingUp className="size-4 text-brand-teal" aria-hidden="true" />
                  </span>
                  Revenue Trend
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-1">Monthly collections over the last 6 months</p>
              </CardHeader>
              <CardContent>
                <div className="flex items-end gap-2 sm:gap-3 h-44">
                  {trendBars.map((item, idx) => {
                    const height = Math.max(8, (item.revenue / maxRev) * 100);
                    return (
                      <div
                        key={idx}
                        className="group flex h-full flex-1 flex-col items-center justify-end"
                        title={`${item.month}: ${formatCurrency(item.revenue)}`}
                      >
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {formatShortCurrency(item.revenue)}
                        </span>
                        <div className="flex w-full items-end justify-center h-28 mt-1">
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${height}%` }}
                            transition={{ delay: 0.2 + idx * 0.08, duration: 0.5, ease: 'easeOut' }}
                            className="w-full max-w-[40px] rounded-t-lg bg-gradient-to-t from-brand-deep via-brand-teal to-teal-400 transition-opacity group-hover:opacity-85"
                          />
                        </div>
                        <span className="mt-1.5 text-[10px] text-muted-foreground">{item.month}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Recent Activity */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand-teal/10">
                  <Activity className="size-4 text-brand-teal" aria-hidden="true" />
                </span>
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {recentActivity.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {recentActivity.slice(0, 8).map((item: { action: string; description: string; createdAt: string }, index: number) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className={`mt-0.5 p-2 rounded-lg border shrink-0 ${
                        item.action.includes('TENANT') ? 'bg-emerald-50 border-emerald-100 text-emerald-600' :
                        item.action.includes('PAYMENT') ? 'bg-green-50 border-green-100 text-green-700' :
                        item.action.includes('BED') ? 'bg-teal-50 border-teal-100 text-teal-600' :
                        'bg-muted border-border text-muted-foreground'
                      }`}>
                        {item.action.includes('TENANT') ? <Users className="size-3.5" aria-hidden="true" /> :
                         item.action.includes('PAYMENT') ? <CreditCard className="size-3.5" aria-hidden="true" /> :
                         item.action.includes('BED') ? <BedDouble className="size-3.5" aria-hidden="true" /> :
                         <Activity className="size-3.5" aria-hidden="true" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground truncate">{item.description || item.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                    <Activity className="size-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <p className="text-sm text-muted-foreground">No activity yet. Start by adding a PG!</p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Rent Due List */}
      {!noPGs && rentDue.length > 0 && (
        <motion.div variants={sectionItem}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-100">
                  <CalendarDays className="size-4 text-amber-600" aria-hidden="true" />
                </span>
                Rent Due / Overdue
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">{rentDue.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {rentDue.map((r: { tenantName: string; phone: string; amount: number; dueDay: number; pgName: string; status: string; bookingId?: string; booking_id?: string }, i: number) => {
                  const waMsg = encodeURIComponent(
                    `Hi ${r.tenantName}, your rent of ${formatCurrency(r.amount)} for this month is due. Please pay at the earliest. - ${currentUser?.name || 'StayEg Owner'}`
                  );
                  const bookingKey = r.bookingId || r.booking_id || null;
                  const openTenant = () => {
                    if (bookingKey) {
                      setSelectedTenantId(bookingKey);
                      setCurrentView('OWNER_TENANT_DETAIL');
                    } else {
                      // Analytics rows carry no booking id — go to the tenants list instead.
                      setCurrentView('OWNER_TENANTS');
                    }
                  };
                  return (
                    <div
                      key={i}
                      role="button"
                      tabIndex={0}
                      onClick={openTenant}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTenant(); } }}
                      title="Open tenant"
                      className="flex items-center gap-2.5 sm:gap-3 p-3 rounded-xl border border-border/60 bg-background hover:bg-muted/40 hover:border-amber-200/60 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100 text-xs font-bold text-amber-700">
                        {(r.tenantName || '?').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{r.tenantName}</p>
                        <p className="text-xs text-muted-foreground truncate">{r.pgName} &bull; Due day: {r.dueDay}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-foreground">{formatCurrency(r.amount)}</p>
                        <Badge className={`${r.status === 'OVERDUE' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'} text-[10px] px-1.5 py-0`}>
                          {r.status === 'OVERDUE' ? 'Overdue' : 'Due Soon'}
                        </Badge>
                      </div>
                      {r.phone && (
                        <a
                          href={`https://wa.me/${toWaPhone(r.phone)}?text=${waMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-green-200 bg-green-100 text-green-700 transition-colors hover:bg-green-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
                          title="Send WhatsApp reminder"
                          aria-label={`Send WhatsApp rent reminder to ${r.tenantName}`}
                        >
                          <Phone className="size-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Plan Info */}
      <motion.div variants={sectionItem}>
        <Card className="border-gold/30 bg-gradient-to-r from-gold-light/70 via-background to-background shadow-gold-sm">
          <CardContent className="p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gradient-to-br from-gold-light to-gold/25">
                  <Crown className="size-5 text-gold-dark" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground">StayEg Free</h3>
                    <Badge className="border border-gold/30 bg-gold/15 text-gold-dark text-xs">1 Year Free</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">
                    Founding PG Owner plan — core tools are free for your first year.
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Pro billing unlocks once paid plans launch.</p>
                </div>
              </div>
              <Button variant="outline" size="sm" className="border-gold/40 text-gold-dark hover:bg-gold/10 shrink-0" disabled>
                Coming Soon
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Owner Feedback & Experience Card — posts to /api/app-feedback with OWNER role */}
      <motion.div variants={sectionItem}>
        <Card className="border-brand-teal/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-brand-teal/10">
                <MessageSquare className="size-4 text-brand-teal" aria-hidden="true" />
              </span>
              How is StayEg helping your PG?
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Tell us what saves you time or what feature you need next — owner feedback decides our roadmap.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {fbSubmitted ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-emerald-800">Thank you for sharing your feedback!</p>
                  <p className="text-xs text-emerald-700 mt-0.5">We also sent a confirmation inside your Notifications bell.</p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => setFbSubmitted(false)}>
                  Send another
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Rate StayEg">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFbRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="p-1 rounded-md hover:bg-muted transition-colors"
                      >
                        <Star
                          className={`size-5 ${star <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ['GENERAL', 'Experience'],
                      ['FEATURE_REQUEST', 'Feature Idea'],
                      ['UX_DESIGN', 'Ease of Use'],
                      ['BUG', 'Issue'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFbCategory(key)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          fbCategory === key
                            ? 'bg-brand-teal text-white border-brand-teal'
                            : 'bg-background text-muted-foreground border-border hover:border-brand-teal/40'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="Example: Bulk rent receipt sharing on WhatsApp or electricity meter billing would help my PG daily..."
                  rows={2}
                  maxLength={1000}
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={submitOwnerFeedback}
                    disabled={fbSubmitting || !fbMessage.trim()}
                    className="bg-gradient-to-r from-brand-deep to-brand-teal text-white"
                  >
                    {fbSubmitting ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : <Send className="size-3.5 mr-1.5" />}
                    Send Owner Feedback
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Roadmap — capabilities being polished before public release */}
      <motion.div variants={sectionItem}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">On the way</CardTitle>
            <p className="text-xs text-muted-foreground">Capabilities we have built and are polishing before they unlock for everyone. Tap one to see the status.</p>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {locksForSurface('owner').map((f) => (
              <LockedFeatureCard key={f.key} feature={f} />
            ))}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
