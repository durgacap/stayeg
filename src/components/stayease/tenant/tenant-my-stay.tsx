'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO, isPast, isToday, differenceInDays } from 'date-fns';
import {
  Home, MapPin, BedDouble, IndianRupee, CalendarDays, Phone,
  CreditCard, CheckCircle2, AlertTriangle, Clock, ChevronRight,
  ChevronDown, ChevronUp, ShieldCheck, Star, FileText, Search,
  UtensilsCrossed, Shirt, Wifi, Snowflake, Zap, BookOpen,
  Sparkles, Eye, KeyRound, DoorOpen, Bell, Users, Heart,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import { useAppStore } from '@/store/use-app-store';
import { isDemoMode } from '@/lib/api-client';
import { getDemoBookings, getDemoPayments, getDemoPGs } from '@/lib/demo-data';
import { staggerContainer, staggerItem, slideUp, fadeIn } from '@/lib/animations';
import type { AppView } from '@/lib/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface DemoBooking {
  id: string;
  pg_id: string;
  status: string;
  check_in_date: string;
  advance_paid: number;
  pg?: {
    id: string; name: string; address: string; city: string;
    images?: string[];
  };
  bed?: {
    id: string; bed_number: number; status: string; price: number;
    room?: { room_code: string; room_type: string; floor: number };
  };
}

interface DemoPayment {
  id: string;
  amount: number;
  type: string;
  status: string;
  due_date?: string;
  paid_date?: string;
  method?: string;
}

// ---------------------------------------------------------------------------
// House rules
// ---------------------------------------------------------------------------
const HOUSE_RULES = [
  { title: 'Visiting Hours', detail: 'Visitors allowed between 9 AM – 9 PM only. No overnight guests without prior approval.' },
  { title: 'Quiet Hours', detail: '11 PM – 7 AM. Please maintain silence during these hours for the comfort of all residents.' },
  { title: 'Smoking & Alcohol', detail: 'Strictly prohibited inside rooms. Designated areas only, if available.' },
  { title: 'Food in Rooms', detail: 'Non-veg food not allowed in vegetarian PGs. Keep rooms clean after meals.' },
  { title: 'Check-out Notice', detail: '30 days advance notice required for check-out. Security deposit refunded within 15 days.' },
  { title: 'Damage Policy', detail: 'Any damages to room/property will be deducted from security deposit.' },
];

// ---------------------------------------------------------------------------
// Move-in Checklist
// ---------------------------------------------------------------------------
const MOVE_IN_CHECKLIST = [
  { label: 'KYC Documents submitted', done: true },
  { label: 'Security deposit paid', done: true },
  { label: 'Room inspection completed', done: true },
  { label: 'WiFi credentials received', done: false },
  { label: 'House rules acknowledged', done: false },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantMyStay() {
  const { currentUser, setCurrentView } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState<DemoBooking | null>(null);
  const [payments, setPayments] = useState<DemoPayment[]>([]);
  const [showAllRules, setShowAllRules] = useState(false);
  const demo = isDemoMode();

  // Load data
  useEffect(() => {
    const timer = setTimeout(() => {
      if (demo) {
        const userId = currentUser?.id || 'tenant-1';
        const bookings = getDemoBookings({ userId });
        const active = bookings.find((b: any) => b.status === 'ACTIVE');
        setBooking((active || null) as unknown as DemoBooking | null);

        if (active) {
          const allPayments = getDemoPayments({ userId, pgId: active.pg_id });
          setPayments(allPayments);
        }
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [demo, currentUser?.id]);

  // Computed
  const pendingPayments = payments.filter((p) => p.status === 'PENDING' && p.type === 'RENT');
  const completedPayments = payments.filter((p) => p.status === 'COMPLETED' && p.type === 'RENT').slice(-3);
  const nextDue = pendingPayments[0];
  const checklistDone = MOVE_IN_CHECKLIST.filter((c) => c.done).length;
  const checklistTotal = MOVE_IN_CHECKLIST.length;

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
  // Render: Empty state (no booking)
  // ---------------------------------------------------------------------------
  if (!booking) {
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
          <h2 className="text-lg font-bold text-foreground">No Active Stay</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-[260px]">
            You haven&apos;t checked into any PG yet. Explore available PGs and book your stay!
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
  // Render: Active booking
  // ---------------------------------------------------------------------------
  const pgImage = booking.pg?.images?.[0] || '';
  const bedPrice = booking.bed?.price || 0;
  const daysSinceCheckIn = differenceInDays(new Date(), parseISO(booking.check_in_date));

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

      {/* ---- PG Card ---- */}
      <motion.div variants={slideUp} initial="hidden" animate="visible">
        <Card className="overflow-hidden border-brand-teal/15 shadow-lg shadow-brand-teal/5">
          {/* PG Image Header */}
          <div className="relative h-36 bg-gradient-to-r from-brand-teal to-brand-deep">
            {pgImage && (
              <Image src={pgImage} alt={booking.pg?.name || ''} fill className="object-cover opacity-50" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
            <div className="absolute top-3 left-3">
              <Badge className="bg-green-500 text-white text-[10px] px-2 py-0.5 border-0 gap-1">
                <CheckCircle2 className="size-3" /> Active
              </Badge>
            </div>
            <div className="absolute top-3 right-3">
              <Badge className="bg-white/90 text-brand-teal text-[10px] px-2 py-0.5 border-0 font-semibold">
                Day {Math.max(1, daysSinceCheckIn)}
              </Badge>
            </div>
            <div className="absolute bottom-3 left-4 right-4">
              <h2 className="text-white font-bold text-base leading-tight truncate">
                {booking.pg?.name}
              </h2>
              <p className="text-white/70 text-xs mt-0.5 flex items-center gap-1">
                <MapPin className="size-3" /> {booking.pg?.address}
              </p>
            </div>
          </div>

          <CardContent className="p-4 space-y-3">
            {/* Room & Bed info */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50">
                <BedDouble className="size-4 text-brand-teal shrink-0" />
                <div>
                  <p className="text-[10px] text-muted-foreground">Room</p>
                  <p className="text-xs font-semibold text-foreground">{booking.bed?.room?.room_code} · Floor {booking.bed?.room?.floor}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/50">
                <KeyRound className="size-4 text-brand-teal shrink-0" />
                <div>
                  <p className="text-[10px] text-muted-foreground">Bed</p>
                  <p className="text-xs font-semibold text-foreground">#{booking.bed?.bed_number} · {booking.bed?.room?.room_type}</p>
                </div>
              </div>
            </div>

            {/* Check-in date */}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" />
              <span>Checked in: {format(parseISO(booking.check_in_date), 'dd MMM yyyy')}</span>
            </div>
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

            {nextDue ? (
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
                    className="h-8 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium px-4"
                  >
                    <CreditCard className="size-3.5 mr-1" /> Pay Now
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-green-50 border border-green-200/50 flex items-center gap-2">
                <CheckCircle2 className="size-4 text-green-600" />
                <span className="text-xs font-medium text-green-700">All rent payments are up to date!</span>
              </div>
            )}

            {/* Recent payments */}
            {completedPayments.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Recent Payments</p>
                {completedPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="size-3 text-green-500" />
                      <span className="text-xs text-foreground">
                        {p.paid_date ? format(parseISO(p.paid_date), 'dd MMM') : '—'}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-foreground">₹{p.amount.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Move-in Checklist ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-foreground">Move-in Checklist</h3>
              <span className="text-xs text-muted-foreground">{checklistDone}/{checklistTotal}</span>
            </div>
            <Progress value={(checklistDone / checklistTotal) * 100} className="h-1.5 mb-3" />
            <div className="space-y-2">
              {MOVE_IN_CHECKLIST.map((item, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <div className={`size-5 rounded-full flex items-center justify-center shrink-0 ${item.done ? 'bg-green-100' : 'bg-muted'}`}>
                    {item.done ? (
                      <CheckCircle2 className="size-3.5 text-green-600" />
                    ) : (
                      <div className="size-1.5 rounded-full bg-muted-foreground/40" />
                    )}
                  </div>
                  <span className={`text-xs ${item.done ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- House Rules ---- */}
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
                  {HOUSE_RULES.map((rule, i) => (
                    <div key={i} className="pl-6">
                      <p className="text-xs font-semibold text-foreground">{rule.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{rule.detail}</p>
                    </div>
                  ))}
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </CardContent>
        </Card>
      </motion.div>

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
                { label: 'Raise Issue', icon: AlertTriangle, view: 'TENANT_SUPPORT' as AppView, color: 'text-amber-600 bg-amber-50' },
                { label: 'Emergency', icon: Phone, view: 'TENANT_SUPPORT' as AppView, color: 'text-red-600 bg-red-50' },
                { label: 'Payments', icon: CreditCard, view: 'TENANT_MY_STAY' as AppView, color: 'text-brand-teal bg-brand-teal-light' },
              ].map((action) => (
                <button
                  key={action.label}
                  onClick={() => setCurrentView(action.view)}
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
            <p className="text-xs font-semibold text-red-800">Emergency Contact</p>
            <p className="text-[11px] text-red-600">PG Manager: +91 98765 43210</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs text-red-700 border-red-200 hover:bg-red-50 rounded-lg"
          >
            <Phone className="size-3 mr-1" /> Call
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
