'use client';

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { format, isToday, isPast, parseISO } from 'date-fns';
import {
  Sun, Moon, CloudSun, MessageSquare, Search,
  ChevronRight, IndianRupee, Clock, Building2, Star, MapPin,
  Sparkles, Gift, Zap, ArrowRight, Home, Bell, HelpCircle,
  ShieldCheck, BedDouble,
  BarChart3, IdCard,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppStore } from '@/store/use-app-store';
import { isDemoMode } from '@/lib/api-client';
import { getDemoBookings, getDemoPayments } from '@/lib/demo-data';
import { staggerContainer, staggerItem, fadeIn, slideUp } from '@/lib/animations';
import type { AppView } from '@/lib/types';

interface DirectoryLite {
  id: string; name: string; area: string; rating: number; reviews: number;
  coverImage?: string; priceFrom?: number; genderPolicy?: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel?: string; availableBeds?: number; isVerified?: boolean; verificationRequested?: boolean;
  categoryLabel?: string; popularity?: number;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface DemoPG {
  id: string;
  name: string;
  address: string;
  city: string;
  gender: string;
  price: number;
  rating: number;
  total_reviews: number;
  amenities: string[];
  images: string[];
  is_verified: boolean;
}

interface DemoBooking {
  id: string;
  pg_id: string;
  status: string;
  check_in_date: string;
  advance_paid: number;
  pg?: { id: string; name: string; address: string; city: string; images?: string[] };
  bed?: { id: string; bed_number: number; status: string; price: number; room?: { room_code: string; room_type: string; floor: number } };
}

interface DemoPayment {
  id: string;
  amount: number;
  type: string;
  status: string;
  due_date?: string;
  paid_date?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getGreeting(): { text: string; icon: typeof Sun } {
  const h = new Date().getHours();
  if (h < 12) return { text: 'Good Morning', icon: Sun };
  if (h < 17) return { text: 'Good Afternoon', icon: CloudSun };
  return { text: 'Good Evening', icon: Moon };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantHome() {
  const { currentUser, setCurrentView, setSelectedDirectoryId } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [activeBooking, setActiveBooking] = useState<DemoBooking | null>(null);
  const [pendingPayments, setPendingPayments] = useState<DemoPayment[]>([]);
  const [featured, setFeatured] = useState<DirectoryLite[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const demo = isDemoMode();

  // Load real featured PGs from the StayEg directory (top rated)
  useEffect(() => {
    fetch('/api/pg-directory?limit=6&sortBy=rating&facets=false')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setFeatured((d?.listings || []) as DirectoryLite[]))
      .catch(() => null)
      .finally(() => setFeaturedLoading(false));
  }, []);

  // Load demo data
  useEffect(() => {
    const timer = setTimeout(() => {
      if (demo) {
        const userId = currentUser?.id || 'tenant-1';
        const bookings = getDemoBookings({ userId });
        const active = bookings.find((b: any) => b.status === 'ACTIVE');
        setActiveBooking((active || null) as unknown as DemoBooking | null);

        if (active) {
          const payments = getDemoPayments({ userId, pgId: active.pg_id });
          setPendingPayments(payments.filter((p: any) => p.status === 'PENDING'));
        }
      }
      setLoading(false);
    }, 400);
    return () => clearTimeout(timer);
  }, [demo, currentUser?.id]);

  const greeting = getGreeting();
  const GreetingIcon = greeting.icon;
  const firstName = currentUser?.name?.split(' ')[0] || 'there';

  // Quick actions
  const quickActions = [
    { label: 'Search PGs', icon: Search, view: 'TENANT_EXPLORE' as AppView, color: 'bg-brand-teal/10 text-brand-teal' },
    { label: 'My Bookings', icon: Home, view: 'TENANT_MY_STAY' as AppView, color: 'bg-green-100 text-green-700' },
    { label: "What's Next", icon: BarChart3, view: 'POLLS' as AppView, color: 'bg-violet-100 text-violet-700' },
    { label: 'Suggest', icon: MessageSquare, view: 'FEEDBACK' as AppView, color: 'bg-rose-100 text-rose-700' },
  ];

  // Special offers
  const offers = [
    { title: 'First Month 10% Off', subtitle: 'Use code STAYEG500', icon: Gift, gradient: 'from-brand-teal to-brand-deep' },
    { title: 'Refer & Earn ₹1000', subtitle: 'Share with friends', icon: Sparkles, gradient: 'from-amber-500 to-orange-500' },
    { title: 'Zero Deposit Month', subtitle: 'Limited time offer', icon: Zap, gradient: 'from-emerald-500 to-teal-600' },
  ];

  // ---------------------------------------------------------------------------
  // Render: Loading
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="px-4 pt-4 pb-24 space-y-5">
        <Skeleton className="h-10 w-3/4 rounded-xl" />
        <div className="grid grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-6 w-32 rounded-lg" />
        <div className="flex gap-3 overflow-hidden">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 w-60 shrink-0 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="px-4 pt-4 pb-24 space-y-5">
      {/* ---- Greeting ---- */}
      <motion.div
        variants={fadeIn}
        initial="hidden"
        animate="visible"
        className="flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-full bg-gradient-to-br from-brand-teal to-brand-deep flex items-center justify-center shadow-md">
            <GreetingIcon className="size-5 text-white" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{greeting.text}</p>
            <h1 className="text-xl font-bold text-foreground -mt-0.5">{firstName} 👋</h1>
          </div>
        </div>
        <button
          onClick={() => setCurrentView('TENANT_SUPPORT')}
          className="relative size-10 rounded-full bg-muted/60 flex items-center justify-center hover:bg-muted transition-colors"
        >
          <Bell className="size-5 text-muted-foreground" />
          {pendingPayments.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-red-500 text-[9px] text-white flex items-center justify-center font-bold">
              {pendingPayments.length}
            </span>
          )}
        </button>
      </motion.div>

      {/* ---- Profile nudges (KYC / phone) ---- */}
      {!demo && (!currentUser?.phone || currentUser?.kycStatus !== 'VERIFIED') && (
        <motion.button
          variants={slideUp}
          initial="hidden"
          animate="visible"
          onClick={() => setCurrentView('TENANT_PROFILE')}
          className="w-full flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-left hover:bg-amber-50 transition-colors"
        >
          <div className="size-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
            <IdCard className="size-4.5 text-amber-700" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-amber-900">Complete your profile verification</p>
            <p className="text-[11px] text-amber-700/90 truncate">
              {!currentUser?.phone ? 'Verify your phone number' : 'Your KYC is not verified yet'} — required before move-in
            </p>
          </div>
          <ChevronRight className="size-4 text-amber-700 shrink-0" />
        </motion.button>
      )}

      {/* ---- Quick Actions ---- */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-4 gap-2.5"
      >
        {quickActions.map((action) => (
          <motion.button
            key={action.label}
            variants={staggerItem}
            whileTap={{ scale: 0.93 }}
            onClick={() => setCurrentView(action.view)}
            className="flex flex-col items-center gap-2 py-3 rounded-2xl bg-card border border-border/60 shadow-sm hover:shadow-md transition-all"
          >
            <div className={`size-10 rounded-xl ${action.color} flex items-center justify-center`}>
              <action.icon className="size-5" />
            </div>
            <span className="text-[11px] font-medium text-foreground leading-tight text-center">{action.label}</span>
          </motion.button>
        ))}
      </motion.div>

      {/* ---- Active Booking Card ---- */}
      {activeBooking ? (
        <motion.div
          variants={slideUp}
          initial="hidden"
          animate="visible"
        >
          <Card className="overflow-hidden border-brand-teal/20 shadow-lg shadow-brand-teal/5">
            <div className="relative h-32 bg-gradient-to-r from-brand-teal to-brand-deep">
              {activeBooking.pg?.images?.[0] && (
                <Image
                  src={activeBooking.pg.images[0]}
                  alt={activeBooking.pg.name}
                  fill
                  className="object-cover opacity-40"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="rounded bg-green-500 text-white text-[10px] px-1.5 py-0 font-medium">Active</span>
                  <ShieldCheck className="size-3.5 text-green-400" />
                </div>
                <h3 className="text-white font-bold text-base leading-tight truncate">
                  {activeBooking.pg?.name || 'Your PG'}
                </h3>
                <p className="text-white/70 text-xs mt-0.5 truncate">
                  {activeBooking.pg?.address || ''}
                </p>
              </div>
            </div>
            <CardContent className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm">
                  <BedDouble className="size-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Room {activeBooking.bed?.room?.room_code} · Bed {activeBooking.bed?.bed_number}</span>
                </div>
                <div className="flex items-center gap-1 text-sm font-semibold text-brand-teal">
                  <IndianRupee className="size-3.5" />
                  {(activeBooking.bed?.price || 0).toLocaleString('en-IN')}/mo
                </div>
              </div>
              {pendingPayments.length > 0 && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200/50">
                  <Clock className="size-4 text-amber-600 shrink-0" />
                  <span className="text-xs text-amber-700 font-medium flex-1">
                    Rent due: ₹{pendingPayments[0].amount.toLocaleString('en-IN')}
                    {pendingPayments[0].due_date && ` · ${format(parseISO(pendingPayments[0].due_date), 'dd MMM')}`}
                  </span>
                  <Button
                    size="sm"
                    className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-3"
                    onClick={() => setCurrentView('TENANT_MY_STAY')}
                  >
                    Pay
                  </Button>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full h-9 rounded-xl text-brand-teal border-brand-teal/30 hover:bg-brand-teal/5 text-xs font-medium"
                onClick={() => setCurrentView('TENANT_MY_STAY')}
              >
                View My Stay <ChevronRight className="size-3.5 ml-1" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      ) : (
        <motion.div
          variants={slideUp}
          initial="hidden"
          animate="visible"
        >
          <Card className="overflow-hidden border-dashed border-2 border-brand-teal/30">
            <CardContent className="p-5 flex flex-col items-center text-center">
              <div className="size-14 rounded-2xl bg-brand-teal/10 flex items-center justify-center mb-3">
                <Building2 className="size-7 text-brand-teal" />
              </div>
              <h3 className="font-semibold text-foreground text-sm">No Active Stay</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-[220px]">
                Find your perfect PG and start your stay with StayEg
              </p>
              <Button
                size="sm"
                className="mt-3 bg-gradient-to-r from-brand-teal to-brand-deep text-white rounded-xl h-9 px-5 text-xs font-medium"
                onClick={() => setCurrentView('TENANT_EXPLORE')}
              >
                <Search className="size-3.5 mr-1.5" /> Explore PGs
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ---- Special Offers ---- */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-sm font-bold text-foreground">Special Offers</h2>
          <span className="text-[11px] text-brand-teal font-medium">View all</span>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-none">
          {offers.map((offer, i) => (
            <motion.div
              key={offer.title}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              whileTap={{ scale: 0.97 }}
              className="shrink-0 w-56"
            >
              <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${offer.gradient} p-4 text-white`}>
                <offer.icon className="absolute top-3 right-3 size-8 text-white/20" />
                <h4 className="font-bold text-sm leading-tight">{offer.title}</h4>
                <p className="text-white/80 text-[11px] mt-1">{offer.subtitle}</p>
                <div className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-medium bg-white/20 rounded-full px-2.5 py-1 backdrop-blur-sm">
                  Claim <ArrowRight className="size-2.5" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* ---- What's Next poll banner ---- */}
      <motion.button
        variants={slideUp}
        initial="hidden"
        animate="visible"
        whileTap={{ scale: 0.98 }}
        onClick={() => setCurrentView('POLLS')}
        className="w-full relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-brand-deep p-4 text-left text-white"
      >
        <BarChart3 className="absolute top-3 right-3 size-8 text-white/20" />
        <p className="text-sm font-bold">What should StayEg build next? 🗳️</p>
        <p className="text-white/80 text-[11px] mt-0.5">Vote on community features, rent-payment benefits &amp; app updates — results decide our roadmap.</p>
        <span className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-medium bg-white/20 rounded-full px-2.5 py-1 backdrop-blur-sm">
          Vote now <ArrowRight className="size-2.5" />
        </span>
      </motion.button>

      {/* ---- Recommended PGs (real directory) ---- */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-sm font-bold text-foreground">Top Rated PGs Near You</h2>
          <button
            onClick={() => setCurrentView('TENANT_EXPLORE')}
            className="text-[11px] text-brand-teal font-medium flex items-center gap-0.5"
          >
            See all 2,400+ <ChevronRight className="size-3" />
          </button>
        </div>
        {featuredLoading ? (
          <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
        ) : (
          <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-3">
            {featured.slice(0, 4).map((pg) => (
              <motion.div key={pg.id} variants={staggerItem} whileTap={{ scale: 0.98 }}>
                <Card
                  className="overflow-hidden border-border/50 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => { setSelectedDirectoryId(pg.id); setCurrentView('PG_DIRECTORY_DETAIL'); }}
                >
                  <div className="flex h-28">
                    <div className="relative w-28 shrink-0 bg-muted">
                      {pg.coverImage && (
                        <img src={pg.coverImage} alt={pg.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      )}
                      {pg.isVerified ? (
                        <div className="absolute top-1.5 left-1.5 bg-brand-teal rounded-full p-0.5">
                          <ShieldCheck className="size-2.5 text-white" />
                        </div>
                      ) : (
                        <span className="absolute top-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8px] font-bold text-slate-500 shadow-sm">
                          Not verified
                        </span>
                      )}
                    </div>
                    <CardContent className="flex-1 p-3 flex flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <h4 className="font-semibold text-sm text-foreground leading-tight truncate">{pg.name}</h4>
                          {pg.rating > 0 && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <Star className="size-3 text-amber-500 fill-amber-500" />
                              <span className="text-xs font-semibold text-foreground">{pg.rating.toFixed(1)}</span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <MapPin className="size-3 text-muted-foreground shrink-0" />
                          <span className="text-[11px] text-muted-foreground truncate">{pg.area}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          {pg.genderPolicy && (
                            <span className="rounded-md bg-brand-teal/10 px-1.5 py-0.5 text-[9px] font-semibold text-brand-teal">
                              {pg.genderPolicy === 'FEMALE' ? 'Ladies' : pg.genderPolicy === 'MALE' ? 'Gents' : 'Co-living'}
                            </span>
                          )}
                          {pg.availableBeds !== undefined && pg.availableBeds > 0 && (
                            <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">{pg.availableBeds} beds open</span>
                          )}
                          {!pg.isVerified && (
                            <span className="rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">Info indicative</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-end mt-1">
                        <div className="flex items-center gap-0.5 font-bold text-sm text-brand-teal">
                          <IndianRupee className="size-3.5" />
                          {(pg.priceFrom || 0).toLocaleString('en-IN')}
                          <span className="text-[10px] font-normal text-muted-foreground">/mo onwards</span>
                        </div>
                      </div>
                    </CardContent>
                  </div>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      {/* ---- Need Help? ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="flex items-center gap-3 p-3.5 rounded-2xl bg-muted/50 border border-border/40"
      >
        <div className="size-9 rounded-xl bg-brand-teal/10 flex items-center justify-center shrink-0">
          <HelpCircle className="size-4.5 text-brand-teal" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-foreground">Need help?</p>
          <p className="text-[11px] text-muted-foreground">Chat with us or raise a ticket</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-brand-teal text-xs font-medium h-8 px-3"
          onClick={() => setCurrentView('TENANT_SUPPORT')}
        >
          Get Help
        </Button>
      </motion.div>
    </div>
  );
}
