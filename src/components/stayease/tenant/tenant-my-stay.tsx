'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO, isPast, isToday, differenceInDays, differenceInCalendarDays } from 'date-fns';
import {
  Home, MapPin, BedDouble, IndianRupee, CalendarDays, Phone,
  CreditCard, CheckCircle2, AlertTriangle, Clock, ChevronRight,
  ChevronDown, ChevronUp, ShieldCheck, Star, FileText, Search,
  UtensilsCrossed, Shirt, Wifi, Snowflake, Zap, BookOpen,
  Sparkles, Eye, KeyRound, DoorOpen, Bell, Users, Heart, XCircle, PartyPopper,
  MessageCircle, Images, Headphones,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { staggerContainer, staggerItem, slideUp, fadeIn } from '@/lib/animations';
import { toast } from '@/lib/toast';
import type { AppView } from '@/lib/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface StayBooking {
  id: string;
  pg_id: string;
  status: string;
  check_in_date: string;
  advance_paid: number;
  created_at?: string;
  pg?: {
    id: string; name: string; address: string; city: string;
    images?: string[];
  };
  bed?: {
    id: string; bed_number: number; status: string; price: number;
    room?: { room_code: string; room_type: string; floor: number };
  };
}

interface StayPayment {
  id: string;
  amount: number;
  type: string;
  status: string;
  due_date?: string;
  paid_date?: string;
  method?: string;
}

interface MenuEntry { dayOfWeek: number; mealType: string; items: string }
interface ResidentOps {
  wifiName?: string; wifiPassword?: string; wifiNotes?: string; houseRules?: string;
  noticePeriodDays?: number; checkInTime?: string; checkOutTime?: string; rentDueDay?: number;
}

const MEAL_LABELS: Record<string, string> = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', SNACKS: 'Snacks', DINNER: 'Dinner' };
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ---------------------------------------------------------------------------
// Status presentation helpers
// ---------------------------------------------------------------------------
const STATUS_META: Record<string, { label: string; badgeClass: string; icon: typeof Clock }> = {
  PENDING: { label: 'Pending confirmation', badgeClass: 'bg-amber-500 text-white', icon: Clock },
  CONFIRMED: { label: 'Confirmed', badgeClass: 'bg-brand-teal text-white', icon: ShieldCheck },
  ACTIVE: { label: 'Active', badgeClass: 'bg-green-500 text-white', icon: CheckCircle2 },
  COMPLETED: { label: 'Completed', badgeClass: 'bg-muted text-muted-foreground', icon: CheckCircle2 },
  CANCELLED: { label: 'Cancelled', badgeClass: 'bg-destructive/10 text-destructive', icon: XCircle },
};

const HOUSE_RULES = [
  { title: 'Visiting Hours', detail: 'Visitors allowed between 9 AM – 9 PM only. No overnight guests without prior approval.' },
  { title: 'Quiet Hours', detail: '11 PM – 7 AM. Please maintain silence during these hours for the comfort of all residents.' },
  { title: 'Smoking & Alcohol', detail: 'Strictly prohibited inside rooms. Designated areas only, if available.' },
  { title: 'Food in Rooms', detail: 'Non-veg food not allowed in vegetarian PGs. Keep rooms clean after meals.' },
  { title: 'Check-out Notice', detail: '30 days advance notice required for check-out. Security deposit refunded within 15 days.' },
  { title: 'Damage Policy', detail: 'Any damages to room/property will be deducted from security deposit.' },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantMyStay() {
  const { currentUser, setCurrentView, setSelectedDirectoryId } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<StayBooking[]>([]);
  const [payments, setPayments] = useState<StayPayment[]>([]);
  const [showAllRules, setShowAllRules] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<StayBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // ── Rent receipt flow (rent is paid directly to the PG — StayEg is free) ──
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CASH' | 'BANK_TRANSFER' | 'CARD'>('UPI');
  const [paySubmitting, setPaySubmitting] = useState(false);

  // ── Resident extras: weekly menu + WiFi / house rules from the PG owner ──
  const [menuEntries, setMenuEntries] = useState<MenuEntry[]>([]);
  const [residentOps, setResidentOps] = useState<ResidentOps | null>(null);
  const [showWifi, setShowWifi] = useState(false);

  // ── PG profile + owner contact (via /api/chat?mode=my-owner) ──
  const [ownerInfo, setOwnerInfo] = useState<{ id: string; name: string; phone: string | null; avatar: string | null } | null>(null);
  const [showFullPayments, setShowFullPayments] = useState(false);

  // Open the full PG profile (photos, facilities, food, reviews, map) — the
  // booking's pg_id always resolves through /api/pg-directory/[id].
  const openPgProfile = useCallback((pgId?: string | null) => {
    if (!pgId) return;
    setSelectedDirectoryId(pgId);
    setCurrentView('PG_DIRECTORY_DETAIL');
  }, [setSelectedDirectoryId, setCurrentView]);

  // Load the tenant's bookings (all statuses) + payments for the current stay
  const load = useCallback(async () => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch(`/api/bookings?userId=${currentUser.id}`);
      const all = res.ok ? await res.json() : [];
      const list: StayBooking[] = Array.isArray(all) ? all : [];
      setBookings(list);

      const active = list.find((b) => ['ACTIVE', 'CONFIRMED', 'PENDING'].includes(b.status));
      if (active) {
        const pres = await authFetch(`/api/payments?userId=${currentUser.id}&pgId=${active.pg_id}`);
        const allPayments = pres.ok ? await pres.json() : [];
        setPayments(Array.isArray(allPayments) ? allPayments : []);
      } else {
        setPayments([]);
      }

      // Resident extras (menu + property info) — non-fatal if unavailable
      if (active) {
        // Resolve the PG owner for the contact card (name + phone). The chat
        // API resolves owners for PENDING bookings too — a tenant waiting for
        // confirmation still needs to reach the PG. Unclaimed directory PGs
        // resolve to the StayEg platform actor.
        try {
          const own = await authFetch('/api/chat?mode=my-owner');
          if (own.ok) {
            const oj = await own.json().catch(() => null);
            if (oj?.success && oj?.data) {
              setOwnerInfo({ id: String(oj.data.id), name: String(oj.data.name || 'PG Owner'), phone: oj.data.phone || null, avatar: oj.data.avatar || null });
            } else {
              setOwnerInfo(null);
            }
          }
        } catch { setOwnerInfo(null); }

        // Menu + WiFi/rules are resident-only extras (ACTIVE/CONFIRMED)
        if (['ACTIVE', 'CONFIRMED'].includes(active.status)) {
          try {
            const mres = await authFetch('/api/owner/menu?tenantView=1');
            if (mres.ok) {
              const mdata = await mres.json();
              setMenuEntries(Array.isArray(mdata?.entries) ? mdata.entries : []);
            }
            const ores = await authFetch('/api/owner/ops-settings?tenantView=1');
            if (ores.ok) {
              const odata = await ores.json();
              setResidentOps(odata?.settings || null);
            }
          } catch { /* extras are optional */ }
        } else {
          setMenuEntries([]);
          setResidentOps(null);
        }
      } else {
        setMenuEntries([]);
        setResidentOps(null);
        setOwnerInfo(null);
      }
    } catch {
      setBookings([]);
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Computed: current stay = ACTIVE > CONFIRMED > newest PENDING
  const currentBooking =
    bookings.find((b) => b.status === 'ACTIVE') ||
    bookings.find((b) => b.status === 'CONFIRMED') ||
    bookings.find((b) => b.status === 'PENDING') ||
    null;

  const pastBookings = bookings.filter(
    (b) => ['COMPLETED', 'CANCELLED'].includes(b.status) && b.id !== currentBooking?.id
  );

  const pendingPayments = payments.filter((p) => p.status === 'PENDING' && p.type === 'RENT');
  const completedPayments = payments.filter((p) => p.status === 'COMPLETED' && p.type === 'RENT');
  const nextDue = pendingPayments[0];

  // Cancel a FREE booking (allowed while pending/confirmed)
  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await authFetch('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cancelTarget.id, status: 'CANCELLED' }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Could not cancel the booking');
      toast.success('Booking cancelled — no charges applied (it was free).');
      setCancelTarget(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not cancel the booking');
    } finally {
      setCancelling(false);
    }
  };

  // Submit a rent receipt (tenant paid the PG directly; the PG confirms it)
  const openPayDialog = (amount: number) => {
    if (!currentBooking) return;
    setPayAmount(amount || currentBooking.bed?.price || 0);
    setPayMethod('UPI');
    setPayDialogOpen(true);
  };

  const submitRentReceipt = async () => {
    if (!currentBooking || payAmount <= 0) return;
    setPaySubmitting(true);
    try {
      const res = await authFetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id,
          pgId: currentBooking.pg_id,
          bookingId: currentBooking.id,
          amount: payAmount,
          type: 'RENT',
          method: payMethod,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Could not submit the rent receipt');
      toast.success('Rent receipt submitted — the PG will confirm your payment shortly.');
      setPayDialogOpen(false);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not submit the rent receipt');
    } finally {
      setPaySubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Render: Loading
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-6 pb-24 space-y-4">
        <Skeleton className="h-8 w-32 rounded-lg" />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render: Empty state (no bookings at all)
  // ---------------------------------------------------------------------------
  if (bookings.length === 0) {
    return (
      <div className="px-4 pt-4 pb-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center text-center py-12"
        >
          <div className="size-20 rounded-3xl bg-brand-teal/10 flex items-center justify-center mb-5">
            <DoorOpen className="size-10 text-brand-teal" />
          </div>
          <h2 className="text-lg font-bold text-foreground">No Bookings Yet</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-[260px]">
            You haven&apos;t booked any PG yet. Explore available PGs and book your stay — booking is completely FREE!
          </p>
          <Button
            className="mt-5 bg-gradient-to-r from-brand-teal to-brand-deep text-white rounded-xl h-11 px-6 text-sm font-medium"
            onClick={() => setCurrentView('TENANT_EXPLORE')}
          >
            <Search className="size-4 mr-2" /> Find a PG
          </Button>
        </motion.div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render: Current booking card (or "no active stay" card when only past ones exist)
  // ---------------------------------------------------------------------------
  const pgImage = currentBooking?.pg?.images?.[0] || '';
  const bedPrice = currentBooking?.bed?.price || 0;
  const moveIn = currentBooking ? parseISO(currentBooking.check_in_date) : null;
  const daysToMoveIn = moveIn ? differenceInCalendarDays(moveIn, new Date()) : 0;
  const statusMeta = currentBooking ? (STATUS_META[currentBooking.status] || STATUS_META.PENDING) : STATUS_META.PENDING;

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-6 pb-24 space-y-4">
      {/* ---- Header ---- */}
      <motion.h1
        variants={fadeIn}
        initial="hidden"
        animate="visible"
        className="text-lg font-bold text-foreground"
      >
        My Stay
      </motion.h1>

      {currentBooking ? (
        <>
          {/* ---- PG Card ---- */}
          <motion.div variants={slideUp} initial="hidden" animate="visible">
            <Card className="overflow-hidden border-brand-teal/15 shadow-lg shadow-brand-teal/5">
              {/* PG Image Header */}
              <div className="relative h-36 bg-gradient-to-r from-brand-teal to-brand-deep">
                {pgImage && (
                  <Image src={pgImage} alt={currentBooking.pg?.name || ''} fill className="object-cover opacity-50" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
                <div className="absolute top-3 left-3">
                  <Badge className={`${statusMeta.badgeClass} text-[10px] px-2 py-0.5 border-0 gap-1`}>
                    <statusMeta.icon className="size-3" /> {statusMeta.label}
                  </Badge>
                </div>
                <div className="absolute top-3 right-3">
                  {currentBooking.status === 'ACTIVE' ? (
                    <Badge className="bg-white/90 text-brand-teal text-[10px] px-2 py-0.5 border-0 font-semibold">
                      Day {Math.max(1, differenceInDays(new Date(), moveIn || new Date()))}
                    </Badge>
                  ) : (
                    <Badge className="bg-white/90 text-brand-teal text-[10px] px-2 py-0.5 border-0 font-semibold">
                      {daysToMoveIn > 0 ? `in ${daysToMoveIn} day${daysToMoveIn === 1 ? '' : 's'}` : daysToMoveIn === 0 ? 'Today' : 'Move-in passed'}
                    </Badge>
                  )}
                </div>
                <div className="absolute bottom-3 left-4 right-4">
                  <h2 className="text-white font-bold text-base leading-tight truncate">
                    {currentBooking.pg?.name}
                  </h2>
                  <p className="text-white/70 text-xs mt-0.5 flex items-center gap-1">
                    <MapPin className="size-3" /> {currentBooking.pg?.address}
                  </p>
                </div>
              </div>

              {/* Tap anywhere on the card (or the CTA below) to open the full
                  PG profile — photos, facilities, food, reviews, location. */}
              <div
                role="button"
                tabIndex={0}
                aria-label={`View full profile of ${currentBooking.pg?.name || 'your PG'}`}
                onClick={() => openPgProfile(currentBooking.pg_id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openPgProfile(currentBooking.pg_id); }}
                className="cursor-pointer"
              >
              <CardContent className="p-4 space-y-3">
                {/* Room & Bed info */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50">
                    <BedDouble className="size-4 text-brand-teal shrink-0" />
                    <div>
                      <p className="text-[10px] text-muted-foreground">Room</p>
                      <p className="text-xs font-semibold text-foreground">{currentBooking.bed?.room?.room_code || '—'}{currentBooking.bed?.room?.floor ? ` · Floor ${currentBooking.bed.room.floor}` : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50">
                    <KeyRound className="size-4 text-brand-teal shrink-0" />
                    <div>
                      <p className="text-[10px] text-muted-foreground">Bed</p>
                      <p className="text-xs font-semibold text-foreground">#{currentBooking.bed?.bed_number ?? '—'} · {currentBooking.bed?.room?.room_type || '—'}</p>
                    </div>
                  </div>
                </div>

                {/* Check-in / move-in date */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  <span>
                    {currentBooking.status === 'ACTIVE' ? 'Checked in: ' : 'Move-in date: '}
                    {format(moveIn || new Date(), 'dd MMM yyyy')}
                  </span>
                </div>

                {/* FREE booking banner */}
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <PartyPopper className="size-4 text-emerald-600" />
                    <span className="text-xs font-semibold text-emerald-800">FREE booking — ₹0 paid to StayEg</span>
                  </div>
                  <span className="text-[10px] text-emerald-700">Pay rent directly at the PG</span>
                </div>

                {/* Cancel (allowed pre move-in for pending/confirmed) */}
                {['PENDING', 'CONFIRMED'].includes(currentBooking.status) && (
                  <button
                    onClick={() => setCancelTarget(currentBooking)}
                    className="w-full text-center text-[11px] font-medium text-muted-foreground hover:text-destructive transition-colors py-1.5 rounded-lg hover:bg-destructive/5"
                  >
                    Plans changed? Cancel this booking (free, one tap)
                  </button>
                )}
                </CardContent>
              </div>
              <div className="px-4 pb-4 -mt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openPgProfile(currentBooking.pg_id)}
                  className="w-full h-9 rounded-xl text-brand-teal border-brand-teal/30 hover:bg-brand-teal/5 text-xs font-medium"
                >
                  <Images className="size-3.5 mr-1.5" /> View PG profile, photos &amp; reviews
                  <ChevronRight className="size-3.5 ml-1" />
                </Button>
              </div>
            </Card>
          </motion.div>

          {/* ---- Your PG Owner / Contact ---- */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
          >
            <Card className="border-border/50 shadow-sm">
              <CardContent className="p-4">
                <h3 className="text-sm font-bold text-foreground mb-2.5 flex items-center gap-1.5">
                  <Headphones className="size-4 text-brand-teal" /> Your PG Contact
                </h3>
                {ownerInfo ? (
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-full bg-brand-teal/10 flex items-center justify-center shrink-0 font-bold text-brand-teal">
                      {ownerInfo.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {ownerInfo.id === 'admin-1' || /^admin/i.test(ownerInfo.name)
                          ? 'StayEg Platform Team'
                          : ownerInfo.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {ownerInfo.id === 'admin-1' || /^admin/i.test(ownerInfo.name)
                          ? 'StayEg-managed PG — we coordinate with the owner for you'
                          : 'PG Owner / Manager'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ownerInfo.phone && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg text-xs text-brand-teal border-brand-teal/30 hover:bg-brand-teal/5 px-2.5"
                          onClick={() => { window.location.href = `tel:${ownerInfo.phone}`; }}
                        >
                          <Phone className="size-3.5 mr-1" /> Call
                        </Button>
                      )}
                      <Button
                        size="sm"
                        className="h-8 rounded-lg text-xs bg-gradient-to-r from-brand-deep to-brand-teal text-white px-2.5"
                        onClick={() => setCurrentView('TENANT_SUPPORT')}
                      >
                        <MessageCircle className="size-3.5 mr-1" /> Chat
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Owner contact unlocks once your booking is confirmed.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 rounded-lg text-xs text-brand-teal border-brand-teal/30 hover:bg-brand-teal/5"
                      onClick={() => setCurrentView('TENANT_SUPPORT')}
                    >
                      <MessageCircle className="size-3.5 mr-1" /> Support
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* ---- Rent Payment Card ---- */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
          >
            <Card className="border-border/50 shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-foreground">Rent Payment</h3>
                  <div className="flex items-center gap-0.5 font-bold text-brand-teal text-sm">
                    <IndianRupee className="size-3.5" />
                    {bedPrice.toLocaleString('en-IN')}/mo
                  </div>
                </div>

                {currentBooking.status === 'PENDING' ? (
                  <div className="p-3 rounded-xl bg-brand-teal/5 border border-brand-teal/20 flex items-center gap-2">
                    <Clock className="size-4 text-brand-teal" />
                    <span className="text-xs font-medium text-brand-teal">
                      Rent tracking starts once the PG confirms your booking.
                    </span>
                  </div>
                ) : nextDue ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/50 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="size-4 text-amber-600" />
                        <span className="text-xs font-medium text-amber-700">Rent Due</span>
                      </div>
                      <span className="text-xs text-amber-600">
                        Due: {nextDue.due_date ? format(parseISO(nextDue.due_date), 'dd MMM yyyy') : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-amber-800">
                        ₹{nextDue.amount.toLocaleString('en-IN')}
                      </span>
                      <Button
                        size="sm"
                        onClick={() => openPayDialog(nextDue.amount)}
                        className="h-8 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium px-4"
                      >
                        <CreditCard className="size-3.5 mr-1" /> Pay Now
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-green-50 border border-green-200/50 flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-green-600" />
                      <span className="text-xs font-medium text-green-700">No rent dues recorded by your PG.</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground px-1">
                      Paid your rent directly to the PG? Submit the receipt below — StayEg records it so your payment history and stay documents stay complete.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openPayDialog(bedPrice)}
                      className="w-full h-8 rounded-lg text-xs font-medium"
                    >
                      <FileText className="size-3.5 mr-1.5" /> Submit rent receipt
                    </Button>
                  </div>
                )}

                {/* Payment history — full, expandable (was capped at 3) */}
                {completedPayments.length > 0 && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Payment History ({completedPayments.length})
                      </p>
                      {completedPayments.length > 3 && (
                        <button
                          onClick={() => setShowFullPayments((v) => !v)}
                          className="text-[10px] font-semibold text-brand-teal hover:underline"
                        >
                          {showFullPayments ? 'Show less' : `Show all ${completedPayments.length}`}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {(showFullPayments ? completedPayments : completedPayments.slice(0, 3)).map((p) => (
                        <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-border/30 last:border-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2 className="size-3 text-green-500 shrink-0" />
                            <span className="text-xs text-foreground shrink-0">
                              {p.paid_date ? format(parseISO(p.paid_date), 'dd MMM yyyy') : '—'}
                            </span>
                            {p.method && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground shrink-0">
                                {p.method === 'UPI' ? 'UPI' : p.method === 'CASH' ? 'Cash' : p.method === 'BANK_TRANSFER' ? 'Bank' : 'Card'}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-medium text-foreground shrink-0">₹{p.amount.toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-border/40">
                      <span className="text-[10px] text-muted-foreground">Total paid to date</span>
                      <span className="text-xs font-bold text-foreground">
                        ₹{completedPayments.reduce((s, p) => s + (p.amount || 0), 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* ---- WiFi & Property Info ---- */}
          {residentOps && (residentOps.wifiName || residentOps.checkInTime) && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}>
              <Card className="border-border/50 shadow-sm">
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                      <Wifi className="size-4 text-brand-teal" /> Property Info
                    </h3>
                    {residentOps.wifiName && (
                      <button
                        onClick={() => setShowWifi((v) => !v)}
                        className="text-[11px] font-medium text-brand-teal hover:underline"
                      >
                        {showWifi ? 'Hide WiFi password' : 'Show WiFi password'}
                      </button>
                    )}
                  </div>
                  {residentOps.wifiName && (
                    <div className="p-3 rounded-xl bg-muted/50 space-y-1">
                      <p className="text-xs"><span className="text-muted-foreground">Network:</span> <span className="font-semibold">{residentOps.wifiName}</span></p>
                      {showWifi && residentOps.wifiPassword && (
                        <p className="text-xs"><span className="text-muted-foreground">Password:</span> <span className="font-mono font-semibold">{residentOps.wifiPassword}</span></p>
                      )}
                      {residentOps.wifiNotes && <p className="text-[11px] text-muted-foreground">{residentOps.wifiNotes}</p>}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-muted-foreground"><Clock className="size-3.5" /> Check-in: <span className="font-medium text-foreground">{residentOps.checkInTime || '—'}</span></div>
                    <div className="flex items-center gap-1.5 text-muted-foreground"><DoorOpen className="size-3.5" /> Check-out: <span className="font-medium text-foreground">{residentOps.checkOutTime || '—'}</span></div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* ---- Weekly Menu ---- */}
          {menuEntries.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <Card className="border-border/50 shadow-sm">
                <CardContent className="p-4">
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5 mb-2.5">
                    <UtensilsCrossed className="size-4 text-brand-teal" /> Today&apos;s Menu
                    <span className="text-[10px] font-medium text-muted-foreground">({DAY_LABELS[new Date().getDay()]})</span>
                  </h3>
                  <div className="space-y-2">
                    {(['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as const).map((meal) => {
                      const today = menuEntries.find((e) => e.dayOfWeek === new Date().getDay() && e.mealType === meal);
                      return (
                        <div key={meal} className="flex items-start gap-2 p-2 rounded-lg bg-muted/40">
                          <span className="text-[10px] font-bold text-brand-teal uppercase tracking-wide w-16 shrink-0 pt-0.5">{MEAL_LABELS[meal]}</span>
                          <span className="text-xs text-foreground">{today?.items || 'Not planned'}</span>
                        </div>
                      );
                    })}
                  </div>
                  <Accordion type="single" collapsible className="mt-2">
                    <AccordionItem value="full-week" className="border-0">
                      <AccordionTrigger className="text-xs font-medium text-brand-teal py-2 hover:no-underline">
                        Full week menu
                      </AccordionTrigger>
                      <AccordionContent className="space-y-1.5">
                        {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                          <div key={day} className="p-2 rounded-lg border border-border/40">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">{DAY_LABELS[day]}</p>
                            <p className="text-[11px] text-foreground leading-relaxed">
                              {(['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as const).map((meal) => {
                                const entry = menuEntries.find((e) => e.dayOfWeek === day && e.mealType === meal);
                                return entry?.items ? `${MEAL_LABELS[meal]}: ${entry.items}` : null;
                              }).filter(Boolean).join(' · ') || 'Menu not planned'}
                            </p>
                          </div>
                        ))}
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </>
      ) : (
        /* All bookings are past — no active stay */
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-5 text-center">
            <DoorOpen className="size-8 text-muted-foreground/50 mx-auto mb-2" />
            <h2 className="text-sm font-bold text-foreground">No Active Stay</h2>
            <p className="text-xs text-muted-foreground mt-1">Book a new PG anytime — booking is free.</p>
            <Button
              size="sm"
              className="mt-3 bg-gradient-to-r from-brand-teal to-brand-deep text-white rounded-xl h-9 px-5 text-xs font-medium"
              onClick={() => setCurrentView('TENANT_EXPLORE')}
            >
              <Search className="size-3.5 mr-1.5" /> Find a PG
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ---- Booking History ---- */}
      {pastBookings.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <Card className="border-border/50 shadow-sm">
            <CardContent className="p-4">
              <h3 className="text-sm font-bold text-foreground mb-2.5">Booking History</h3>
              <div className="space-y-2">
                {pastBookings.slice(0, 6).map((b) => {
                  const meta = STATUS_META[b.status] || STATUS_META.COMPLETED;
                  return (
                    <button
                      key={b.id}
                      onClick={() => openPgProfile(b.pg_id)}
                      className="w-full flex items-center justify-between gap-2 py-2 border-b border-border/40 last:border-0 text-left hover:bg-muted/30 rounded-lg px-1 -mx-1 transition-colors"
                      aria-label={`View PG profile of ${b.pg?.name || 'past stay'}`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{b.pg?.name || 'PG'}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Move-in: {b.check_in_date ? format(parseISO(b.check_in_date), 'dd MMM yyyy') : '—'} · tap to view PG
                        </p>
                      </div>
                      <Badge className={`${meta.badgeClass} text-[9px] px-1.5 py-0 border-0 shrink-0`} variant="secondary">
                        {meta.label}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ---- House Rules ---- */}
      {currentBooking && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <Card className="border-border/50 shadow-sm">
            <CardContent className="p-4">
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="rules" className="border-0">
                  <AccordionTrigger className="py-0 hover:no-underline">
                    <div className="flex items-center gap-2">
                      <BookOpen className="size-4 text-brand-teal" />
                      <h3 className="text-sm font-bold text-foreground">House Rules</h3>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pt-2 space-y-2.5">
                    {/* Owner-configured house rules (PG Settings) come first */}
                    {residentOps?.houseRules?.trim()
                      ? residentOps.houseRules.split('\n').filter((l) => l.trim()).map((rule, i) => (
                          <div key={`owner-${i}`} className="pl-6 flex items-start gap-2">
                            <span className="size-1.5 rounded-full bg-brand-teal mt-1.5 shrink-0" />
                            <p className="text-xs text-foreground leading-relaxed">{rule.trim()}</p>
                          </div>
                        ))
                      : null}
                    {HOUSE_RULES.map((rule, i) => (
                      <div key={i} className="pl-6">
                        <p className="text-xs font-semibold text-foreground">{rule.title}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{rule.detail}</p>
                      </div>
                    ))}
                    {residentOps?.noticePeriodDays ? (
                      <div className="pl-6">
                        <p className="text-xs font-semibold text-foreground">Notice Period</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{residentOps.noticePeriodDays} days advance notice for check-out at this PG.</p>
                      </div>
                    ) : null}
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ---- Quick Actions ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-bold text-foreground mb-3">Quick Actions</h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'My PG Profile', icon: Images, action: () => openPgProfile(currentBooking?.pg_id), color: 'text-brand-teal bg-brand-teal-light' },
                { label: 'Chat Owner', icon: MessageCircle, view: 'TENANT_SUPPORT' as AppView, color: 'text-violet-600 bg-violet-50' },
                { label: 'Raise Issue', icon: AlertTriangle, view: 'TENANT_SUPPORT' as AppView, color: 'text-amber-600 bg-amber-50' },
                { label: 'Emergency', icon: Phone, view: 'TENANT_SUPPORT' as AppView, color: 'text-red-600 bg-red-50' },
                { label: 'Explore PGs', icon: Search, view: 'TENANT_EXPLORE' as AppView, color: 'text-emerald-600 bg-emerald-50' },
                { label: 'Pay Rent', icon: CreditCard, action: () => openPayDialog(bedPrice), color: 'text-amber-600 bg-amber-50' },
              ].map((action) => (
                <button
                  key={action.label}
                  onClick={() => ('action' in action && action.action ? action.action() : action.view && setCurrentView(action.view))}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-xl hover:bg-muted/30 transition-colors"
                >
                  <div className={`size-9 rounded-lg ${action.color} flex items-center justify-center`}>
                    <action.icon className="size-4" />
                  </div>
                  <span className="text-[10px] font-medium text-foreground">{action.label}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Emergency Contact ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.55 }}
        className="p-3.5 rounded-2xl bg-red-50 border border-red-200/50"
      >
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
            <Phone className="size-4 text-red-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-red-800">Need urgent help?</p>
            <p className="text-[11px] text-red-600">Raise an issue from the in-app Support section for the fastest response.</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setCurrentView('TENANT_SUPPORT')}
            className="h-8 text-xs text-red-700 border-red-200 hover:bg-red-50 rounded-lg"
          >
            Get Help
          </Button>
        </div>
      </motion.div>

      {/* ---- Cancel confirmation dialog ---- */}
      <Dialog open={!!cancelTarget} onOpenChange={(open) => { if (!open) setCancelTarget(null); }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cancel booking?</DialogTitle>
            <DialogDescription>
              Your booking at <span className="font-semibold">{cancelTarget?.pg?.name}</span> will be cancelled and the bed released.
              You paid ₹0, so nothing is charged — cancellation is free.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 mt-1">
            <Button variant="outline" className="flex-1" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep booking
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              onClick={confirmCancel}
              disabled={cancelling}
            >
              {cancelling ? 'Cancelling…' : 'Yes, cancel it'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---- Rent receipt dialog ---- */}
      <Dialog open={payDialogOpen} onOpenChange={(open) => { if (!open) setPayDialogOpen(false); }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="size-4 text-brand-teal" /> Rent payment receipt
            </DialogTitle>
            <DialogDescription>
              Record the rent you paid directly to {currentBooking?.pg?.name || 'your PG'} — the PG confirms it and your payment history stays complete.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 mt-1">
            <div className="rounded-xl border border-border/60 bg-muted/40 p-3 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Amount</span>
              <span className="text-base font-bold">₹{payAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-method" className="text-sm font-medium">Payment method</Label>
              <Select value={payMethod} onValueChange={(v) => setPayMethod(v as typeof payMethod)}>
                <SelectTrigger id="pay-method" aria-label="Payment method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UPI">UPI (paid to PG)</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="BANK_TRANSFER">Bank transfer</SelectItem>
                  <SelectItem value="CARD">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              StayEg never charges rent — payments go directly to your PG. The receipt shows as "Pending" until the PG confirms it.
            </p>
            <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={submitRentReceipt} disabled={paySubmitting || payAmount <= 0}>
              {paySubmitting ? 'Submitting…' : 'Submit receipt'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
