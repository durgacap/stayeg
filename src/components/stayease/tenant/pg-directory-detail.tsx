'use client';

/**
 * PGDirectoryDetail — full professional listing page for the 2400+ unverified
 * PG directory (OYO / Zolo style).
 *
 * Sections: photo gallery, overview + highlights, rooms & prices, facilities,
 * food, nearby & top places, Google Maps location, reviews (view + write),
 * house rules & terms, similar PGs, interest/visit/booking CTA, owner claim.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import {
  ArrowLeft, Star, MapPin, BadgeCheck, ShieldAlert, Phone, Heart, Building2,
  Users, Wallet, CalendarClock, UtensilsCrossed, Wifi, Shield, Sparkles,
  Droplets, Navigation, MessageSquareQuote, Home, ChevronDown, Copy, Check,
  FileText, Send, X, Landmark, Train, Hospital, ShoppingBag, GraduationCap, Trees,
  KeyRound, Info, TrendingUp, LineChart, PiggyBank, Zap, BedDouble, PartyPopper,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import type { CostEstimate } from '@/lib/cost-estimation';
import DirectoryCard, { CardOverflowMenu, type DirectoryListingLite } from './directory-card';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RoomOption { sharing: string; label: string; price: number; deposit: number; available: number }
interface NearbyPlace { name: string; type: string; distanceKm: number }
interface FacilityGroup { group: string; items: { label: string; icon: string }[] }
interface FoodInfo { included: boolean; type: string; timings: string; cuisine: string }

interface Enrichment {
  city: string; lat: number; lng: number;
  genderPolicy: 'MALE' | 'FEMALE' | 'UNISEX'; genderLabel: string;
  coverImage: string; images: { url: string; caption: string }[];
  facilities: FacilityGroup[]; roomOptions: RoomOption[];
  nearbyPlaces: NearbyPlace[]; topPlaces: NearbyPlace[];
  description: string; highlights: string[]; benefits: string[]; houseRules: string[];
  food: FoodInfo; securityDepositMonths: number; noticePeriodDays: number; minStayMonths: number;
  languages: string[]; operatingSince: number; totalFloors: number;
  availableBeds: number; totalBeds: number; popularity: number; priceFrom: number;
  areaTier: string; suitableFor: string[];
  costEstimate: CostEstimate;
}

interface Review {
  id: string; userName: string; rating: number; title: string; body: string; helpfulCount: number; createdAt: string;
}

interface DetailPayload {
  listing: DirectoryListingLite & {
    website?: string | null;
    enrichment: Enrichment;
  };
  reviews: Review[];
  interestCount: number;
  myInterest: { id: string; type: string; status: string; moveInDate?: string | null } | null;
  myReview: { id: string; rating: number; title: string; body: string } | null;
  similar: (DirectoryListingLite & { coverImage?: string; priceFrom?: number })[];
}

const PLACE_ICON: Record<string, typeof Train> = {
  METRO: Train, TECH: Building2, HOSPITAL: Hospital, MALL: ShoppingBag,
  MARKET: ShoppingBag, LAKE: Trees, TRANSPORT: Navigation, EDUCATION: GraduationCap, LANDMARK: Landmark,
};

const FACILITY_ICON: Record<string, typeof Wifi> = {
  wifi: Wifi, zap: Sparkles, droplets: Droplets, shield: Shield, sparkles: Sparkles,
  'glass-water': Droplets, snowflake: Sparkles, shirt: Sparkles, tv: Sparkles, 'book-open': FileText,
  bike: Navigation, car: Navigation, dumbbell: Sparkles, bath: Droplets, flame: Sparkles,
  'graduation-cap': GraduationCap, 'square-stack': Home, building: Building2, 'cooking-pot': UtensilsCrossed,
  fingerprint: Shield, armchair: Home,
};

const GENDER_BADGE: Record<string, string> = {
  FEMALE: 'bg-rose-50 text-rose-700 border-rose-200',
  MALE: 'bg-sky-50 text-sky-700 border-sky-200',
  UNISEX: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function PGDirectoryDetail() {
  const { selectedDirectoryId, setSelectedDirectoryId, goBack, setCurrentView, isLoggedIn, currentUser } = useAppStore();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [showAllFacilities, setShowAllFacilities] = useState(false);
  const [copied, setCopied] = useState(false);

  // dialogs
  const [interestOpen, setInterestOpen] = useState(false);
  const [interestType, setInterestType] = useState<'INTEREST' | 'VISIT' | 'BOOKING'>('INTEREST');
  const [claimOpen, setClaimOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  // interest form
  const [iName, setIName] = useState('');
  const [iPhone, setIPhone] = useState('');
  const [iDate, setIDate] = useState('');
  const [iSharing, setISharing] = useState('');
  const [iMsg, setIMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // ── FREE instant booking flow (real booking via /api/bookings/directory) ──
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bSharing, setBSharing] = useState('ANY');
  const [bDate, setBDate] = useState('');
  const [bSubmitting, setBSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<null | {
    bookingId: string;
    pgName: string;
    area: string;
    sharingLabel: string;
    bedNumber: number;
    roomCode: string;
    monthlyRent: number;
    moveInDate: string;
  }>(null);

  // claim form — simple: name + phone; owner code is an optional fast-track
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cRole, setCRole] = useState<'OWNER' | 'MANAGER' | 'RELATIVE'>('OWNER');
  const [claimResult, setClaimResult] = useState<string | null>(null);

  // review form
  const [rRating, setRRating] = useState(5);
  const [rTitle, setRTitle] = useState('');
  const [rBody, setRBody] = useState('');
  const [rSubmitting, setRSubmitting] = useState(false);
  const [myInterestState, setMyInterestState] = useState<DetailPayload['myInterest']>(null);

  // Cost estimator: which year is the user viewing
  const [estimateYear, setEstimateYear] = useState<'now' | '2026' | '2027'>('now');

  const load = useCallback(async () => {
    if (!selectedDirectoryId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/pg-directory/${selectedDirectoryId}`);
      if (!res.ok) throw new Error('Failed to load listing');
      const payload = (await res.json()) as DetailPayload;
      setData(payload);
      setMyInterestState(payload.myInterest);
      setActiveImage(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load listing');
    } finally {
      setLoading(false);
    }
  }, [selectedDirectoryId]);

  useEffect(() => {
    load();
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }, [load]);

  useEffect(() => {
    if (currentUser) {
      setIName(currentUser.name || '');
      setIPhone(currentUser.phone || '');
    }
  }, [currentUser]);

  const enrichment = data?.listing.enrichment;
  const listing = data?.listing;

  const overallRating = useMemo(() => {
    if (!data) return { avg: listing?.rating || 0, count: listing?.reviews || 0, appReviews: 0 };
    const appReviews = data.reviews;
    if (appReviews.length === 0) return { avg: listing?.rating || 0, count: listing?.reviews || 0, appReviews: 0 };
    const appAvg = appReviews.reduce((s, r) => s + r.rating, 0) / appReviews.length;
    const baseRating = listing?.rating || 0;
    const baseCount = listing?.reviews || 0;
    const total = baseRating * baseCount + appAvg * appReviews.length;
    const count = baseCount + appReviews.length;
    return { avg: count > 0 ? total / count : 0, count, appReviews: appReviews.length };
  }, [data, listing?.rating, listing?.reviews]);

  // Sticky-bar 2026 estimate: scale the listing's own priceFrom by the model's
  // 2026-vs-today ratio — stays consistent with the card chips.
  const priceFrom2026Estimate = useMemo(() => {
    const ce = data?.listing.enrichment?.costEstimate;
    const pf = data?.listing.enrichment?.priceFrom;
    if (!ce || typeof pf !== 'number' || !ce.current.points[0] || !ce.y2026.points[0]) return null;
    const ratio = ce.y2026.points[0].low / (ce.current.points[0].low || 1);
    return Math.round((pf * ratio) / 50) * 50;
  }, [data]);

  const openInterest = (type: 'INTEREST' | 'VISIT' | 'BOOKING') => {
    if (!isLoggedIn) {
      toast.info('Please login to show interest in this PG');
      setCurrentView('LOGIN');
      return;
    }
    setInterestType(type);
    setInterestOpen(true);
  };

  /* ── FREE booking: open the real booking sheet (₹0 platform fee) ── */
  const openFreeBooking = (sharing?: string) => {
    if (!isLoggedIn) {
      toast.info('Login to book this PG — booking on StayEg is completely FREE');
      setCurrentView('LOGIN');
      return;
    }
    setBSharing(sharing || 'ANY');
    setBDate(iDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setBookingResult(null);
    setBookingOpen(true);
  };

  const submitFreeBooking = async () => {
    if (!listing) return;
    if (!bDate) { toast.error('Please pick your move-in date'); return; }
    setBSubmitting(true);
    try {
      const res = await authFetch('/api/bookings/directory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directoryId: listing.id,
          sharing: bSharing || 'ANY',
          moveInDate: bDate,
          name: iName,
          phone: iPhone,
          message: iMsg,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Booking failed');
      setBookingResult({
        bookingId: payload.booking.id,
        pgName: payload.pg?.name || listing.name,
        area: payload.pg?.area || listing.area,
        sharingLabel: payload.bed?.sharingLabel || 'Selected sharing',
        bedNumber: payload.bed?.bedNumber ?? 0,
        roomCode: payload.bed?.roomCode || '',
        monthlyRent: payload.bed?.monthlyRent || 0,
        moveInDate: payload.booking.checkInDate,
      });
      setMyInterestState({ id: 'booking-' + payload.booking.id, type: 'BOOKING', status: 'CONFIRMED' });
      toast.success('Booking confirmed — you paid ₹0!');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Booking failed');
    } finally {
      setBSubmitting(false);
    }
  };

  const submitInterest = async () => {
    if (!listing) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/pg-directory/interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directoryId: listing.id, type: interestType, name: iName, phone: iPhone, moveInDate: iDate || null, sharing: iSharing || null, message: iMsg }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to submit');
      toast.success(
        interestType === 'BOOKING' ? 'Booking request sent!' : interestType === 'VISIT' ? 'Visit request sent!' : 'Interest recorded!'
      );
      setMyInterestState({ id: payload.interestId, type: interestType, status: 'NEW' });
      setInterestOpen(false);
      setIMsg('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReview = async () => {
    if (!listing) return;
    if (!isLoggedIn) { toast.info('Please login to write a review'); setCurrentView('LOGIN'); return; }
    setRSubmitting(true);
    try {
      const res = await authFetch('/api/pg-directory/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directoryId: listing.id, rating: rRating, title: rTitle, body: rBody }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to submit review');
      toast.success('Review submitted — thank you!');
      setReviewOpen(false);
      setRTitle(''); setRBody('');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to submit review');
    } finally {
      setRSubmitting(false);
    }
  };

  const submitClaim = async () => {
    if (!listing) return;
    if (cName.trim().length < 2) { toast.error('Please enter your full name'); return; }
    if (/\d{10}/.test(cPhone.replace(/\D/g, '').slice(-10)) === false || cPhone.replace(/\D/g, '').length < 10) { toast.error('Enter a valid 10-digit mobile number'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/pg-directory/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directoryId: listing.id, claimCode: cCode.trim() || undefined, ownerName: cName, phone: cPhone, role: cRole, message: `Owner claim from listing page (${listing.name})` }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to submit claim');
      setClaimResult(payload.message || 'Claim submitted. StayEg will verify ownership and contact you within 2–3 working days.');
      toast.success('Claim submitted!');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to submit claim');
    } finally {
      setSubmitting(false);
    }
  };

  const markHelpful = async (reviewId: string) => {
    try {
      const res = await fetch('/api/pg-directory/reviews', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reviewId }),
      });
      if (res.ok) { toast.success('Marked as helpful'); await load(); }
    } catch { /* non-fatal */ }
  };

  const copyAddress = async () => {
    if (!listing) return;
    try {
      await navigator.clipboard.writeText(`${listing.address || ''}, ${listing.area}, ${enrichment?.city || 'Bangalore'}`.replace(/^,\s*/, ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast.success('Address copied');
    } catch { /* clipboard unavailable */ }
  };

  if (!selectedDirectoryId) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <Building2 className="size-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No listing selected.</p>
        <Button onClick={() => setCurrentView('PG_LISTING')}>Explore PGs</Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto p-4 space-y-4" aria-busy="true">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <div className="grid grid-cols-2 gap-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data || !listing || !enrichment) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <ShieldAlert className="size-10 text-destructive" />
        <p className="text-sm text-muted-foreground">{error || 'Listing not found'}</p>
        <Button variant="outline" onClick={goBack}>Go back</Button>
      </div>
    );
  }

  const allFacilities = enrichment.facilities.flatMap((g) => g.items);
  const visibleFacilities = showAllFacilities ? allFacilities : allFacilities.slice(0, 10);
  const mapSrc = `https://maps.google.com/maps?q=${enrichment.lat},${enrichment.lng}&z=15&output=embed`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${enrichment.lat},${enrichment.lng}`;

  return (
    <div className="@container pb-28 md:pb-10">
      <div className="max-w-6xl mx-auto px-4 md:px-6 pt-4 space-y-6">
        {/* ---------------- Gallery ---------------- */}
        <section aria-label="Photos">
          <div className="relative rounded-2xl overflow-hidden bg-muted h-56 md:h-80 shadow-sm">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeImage}
                className="absolute inset-0"
                initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}
              >
                <Image
                  src={enrichment.images[activeImage]?.url || ''}
                  alt={enrichment.images[activeImage]?.caption || `${listing.name} photo ${activeImage + 1}`}
                  fill
                  sizes="(max-width: 768px) 100vw, 768px"
                  className="object-cover"
                  priority={activeImage === 0}
                />
              </motion.div>
            </AnimatePresence>
            <button
              onClick={goBack}
              className="absolute top-3 left-3 rounded-full bg-white/95 p-2 shadow-md hover:bg-white"
              aria-label="Go back"
            >
              <ArrowLeft className="size-4" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-lg bg-black/60 px-2 py-1 text-[10px] text-white">
              {activeImage + 1} / {enrichment.images.length} · {enrichment.images[activeImage]?.caption}
            </span>
            {enrichment.popularity >= 75 && (
              <span className="absolute top-3 right-3 rounded-lg bg-brand-teal px-2.5 py-1 text-[10px] font-bold text-white shadow">
                ★ Popular choice
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]" role="tablist" aria-label="Photo thumbnails">
            {enrichment.images.map((img, i) => (
              <button
                key={img.url + i}
                onClick={() => setActiveImage(i)}
                className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${activeImage === i ? 'border-brand-teal' : 'border-transparent opacity-70 hover:opacity-100'}`}
                aria-label={`Photo ${i + 1}: ${img.caption}`}
                role="tab"
                aria-selected={activeImage === i}
              >
                <span className="relative block h-full w-full">
                  <Image src={img.url} alt="" fill sizes="80px" className="object-cover" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ---------------- Header ---------------- */}
        <section aria-label="Listing summary">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-bold text-foreground">{listing.name}</h1>
                {listing.isVerified ? (
                  <span className="flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><BadgeCheck className="size-3.5" /> Verified</span>
                ) : listing.verificationRequested ? (
                  <span className="flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700"><ShieldAlert className="size-3.5" /> Verification requested</span>
                ) : (
                  <span className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Unverified</span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="size-3.5" /> {listing.address ? `${listing.address}, ` : ''}{listing.area}, {enrichment.city}
                <button onClick={copyAddress} className="ml-1 inline-flex items-center gap-0.5 text-brand-teal hover:underline" aria-label="Copy address">
                  {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                </button>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {overallRating.avg > 0 && (
                  <span className="flex items-center gap-1 rounded-lg bg-brand-teal px-2 py-1 text-xs font-bold text-white">
                    <Star className="size-3 fill-white" /> {overallRating.avg.toFixed(1)}
                    <span className="font-normal opacity-90">({overallRating.count.toLocaleString('en-IN')} reviews)</span>
                  </span>
                )}
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${GENDER_BADGE[enrichment.genderPolicy]}`}>{enrichment.genderLabel}</span>
                <span className="rounded-md border bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">{listing.categoryLabel || listing.category}</span>
                <span className="rounded-md border bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">Since {enrichment.operatingSince}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setReviewOpen(true)} className="gap-1.5">
                <MessageSquareQuote className="size-4" /> Write review
              </Button>
              <CardOverflowMenu
                listing={listing}
                interested={!!myInterestState}
                onInterest={() => setInterestOpen(true)}
              />
            </div>
          </div>
        </section>

        {/* ---------------- Not-verified notice (owner verification in progress) ---------------- */}
        {!listing.isVerified && (
          <div
            role="status"
            aria-label="Listing verification status"
            className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-900">
                {listing.verificationRequested
                  ? 'Owner verification in progress for this PG'
                  : 'This PG is not verified yet'}
              </p>
              <p className="mt-0.5 text-xs text-amber-800/90 leading-relaxed">
                Costs, availability and details shown are indicative market estimates —
                confirm the real cost and info directly with the PG. We are onboarding owners
                right now and verified PGs will start appearing soon.
              </p>
            </div>
          </div>
        )}

        {/* ---------------- Quick facts ---------------- */}
        <section aria-label="Quick facts" className="grid grid-cols-2 @2xl:grid-cols-4 gap-3">
          {[
            { icon: Wallet, label: 'Rent starts', value: `₹${enrichment.priceFrom.toLocaleString('en-IN')}/mo` },
            { icon: Users, label: 'Beds available', value: `${enrichment.availableBeds} of ${enrichment.totalBeds}` },
            { icon: CalendarClock, label: 'Notice period', value: `${enrichment.noticePeriodDays} days` },
            { icon: UtensilsCrossed, label: 'Food', value: enrichment.food.included ? 'Included' : 'Self-cooking' },
          ].map((f) => (
            <div key={f.label} className="rounded-xl border border-border/60 bg-card p-3.5 flex items-center gap-3">
              <div className="rounded-lg bg-brand-teal/10 p-2"><f.icon className="size-4 text-brand-teal" /></div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{f.label}</p>
                <p className="text-sm font-semibold">{f.value}</p>
              </div>
            </div>
          ))}
        </section>

        {/* ---------------- Overview ---------------- */}
        <section aria-label="About this PG" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-base font-semibold mb-2">About this PG</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{enrichment.description}</p>
          <div className="mt-4 grid gap-2">
            {enrichment.highlights.map((h) => (
              <p key={h} className="flex items-start gap-2 text-sm text-foreground/90">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-brand-teal" /> {h}
              </p>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {enrichment.suitableFor.map((s) => (
              <span key={s} className="rounded-full bg-brand-teal/10 px-3 py-1 text-xs font-medium text-brand-teal">Ideal for {s}</span>
            ))}
          </div>
        </section>

        {/* ---------------- Rooms & prices ---------------- */}
        <section aria-label="Rooms and prices" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold">Rooms &amp; Prices</h2>
            <span className="text-[11px] text-muted-foreground">Deposit: {enrichment.securityDepositMonths > 0 ? `${enrichment.securityDepositMonths} month(s) rent` : 'None'} · Min stay {enrichment.minStayMonths} month(s)</span>
          </div>
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b border-border/60">
                  <th className="pb-2 font-medium">Room type</th>
                  <th className="pb-2 font-medium">Monthly rent</th>
                  <th className="pb-2 font-medium">Security deposit</th>
                  <th className="pb-2 font-medium">Availability</th>
                  <th className="pb-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {enrichment.roomOptions.map((r) => (
                  <tr key={r.sharing} className="border-b border-border/40 last:border-0">
                    <td className="py-3 font-medium">{r.label}</td>
                    <td className="py-3">₹{r.price.toLocaleString('en-IN')}<span className="text-muted-foreground text-xs">/mo</span></td>
                    <td className="py-3 text-muted-foreground">{r.deposit > 0 ? `₹${r.deposit.toLocaleString('en-IN')}` : 'None'}</td>
                    <td className="py-3"><span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{r.available} open</span></td>
                    <td className="py-3 text-right">
                      <Button size="sm" onClick={() => openFreeBooking(r.sharing)} className="gap-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white">
                        <Zap className="size-3.5" /> Book FREE
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Real-time market estimates for {enrichment.city} ({enrichment.areaTier.toLowerCase()} tier) — see the full 2026/2027 breakdown below. Final rent is confirmed by the PG owner — StayEg connects you directly after owner verification (no brokerage).
          </p>
        </section>

        {/* ---------------- Real-Time Cost Estimator (Bangalore 2026/2027) ---------------- */}
        {enrichment.costEstimate && (
          <section aria-label="Real-time cost estimator" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <LineChart className="size-4 text-brand-teal" /> Real-Time Cost Estimator
                  <span className="rounded-md bg-brand-teal/10 px-2 py-0.5 text-[10px] font-bold text-brand-teal">Bangalore</span>
                </h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Live market model · updated <span className="font-semibold text-foreground">{enrichment.costEstimate.asOf}</span> · {enrichment.costEstimate.confidence === 'HIGH' ? 'high' : 'low'}-confidence area match
                </p>
              </div>
              {/* Year selector — badges show % change vs TODAY */}
              <div className="flex gap-1" role="tablist" aria-label="Estimate year">
                {([
                  { key: 'now' as const, label: `Now (${enrichment.costEstimate.current.year})` },
                  { key: '2026' as const, label: '2026', badge: enrichment.costEstimate.y2026.cumulativePct },
                  { key: '2027' as const, label: '2027', badge: enrichment.costEstimate.y2027.cumulativePct },
                ]).map((t) => (
                  <button
                    key={t.key}
                    role="tab"
                    aria-selected={estimateYear === t.key}
                    onClick={() => setEstimateYear(t.key)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      estimateYear === t.key
                        ? 'border-brand-teal bg-brand-teal text-white'
                        : 'border-border/60 text-muted-foreground hover:border-brand-teal/50'
                    }`}
                  >
                    {t.label}
                    {t.badge !== undefined && t.badge >= 0.5 && estimateYear !== t.key ? (
                      <span className="ml-1 text-[9px] font-bold text-amber-600">+{t.badge}%</span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const ce = enrichment.costEstimate;
              const active = estimateYear === 'now'
                ? { year: ce.current.year, points: ce.current.points, esc: 0, cum: 0 }
                : estimateYear === '2026'
                  ? { year: ce.y2026.year, points: ce.y2026.points, esc: ce.y2026.escalationPct, cum: ce.y2026.cumulativePct }
                  : { year: ce.y2027.year, points: ce.y2027.points, esc: ce.y2027.escalationPct, cum: ce.y2027.cumulativePct };
              const maxHigh = Math.max(...active.points.map((p) => p.high), 1);
              return (
                <>
                  {/* Escalation banner for projections */}
                  {estimateYear !== 'now' && (
                    <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                      <TrendingUp className="size-3.5 shrink-0 text-amber-600" />
                      <p className="text-[11px] text-amber-900">
                        {active.cum >= 0.5 ? (
                          <><span className="font-bold">{active.year} projection:</span> +{active.cum}% vs today — Bangalore PG-market escalation (8%/yr 2026, 8.5%/yr 2027) compounding from the 2025 baseline</>
                        ) : (
                          <><span className="font-bold">{active.year} view:</span> in line with today&apos;s live market — {active.year} is the current baseline year</>
                        )}
                      </p>
                    </div>
                  )}

                  {/* Per-sharing ranges */}
                  <div className="space-y-2.5" role="list" aria-label={`Estimated rents for ${active.year}`}>
                    {active.points.map((p) => (
                      <div key={p.sharing} role="listitem" className="rounded-xl border border-border/50 bg-background p-3">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-semibold">{p.label}</span>
                          <span className="text-sm font-bold text-foreground">
                            ₹{p.typical.toLocaleString('en-IN')}
                            <span className="text-[10px] font-normal text-muted-foreground">/mo typical</span>
                          </span>
                        </div>
                        {/* Range bar */}
                        <div className="relative h-2 rounded-full bg-muted overflow-hidden" aria-hidden="true">
                          <div
                            className="absolute h-full rounded-full bg-gradient-to-r from-brand-teal/60 to-brand-teal"
                            style={{ left: `${(p.low / maxHigh) * 100}%`, width: `${((p.high - p.low) / maxHigh) * 100}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>₹{p.low.toLocaleString('en-IN')} (budget)</span>
                          <span>₹{p.high.toLocaleString('en-IN')} (premium)</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Move-in & extras grid */}
                  <div className="mt-4 grid grid-cols-2 @2xl:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-border/50 p-3">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground mb-1"><Shield className="size-3" /> Deposit</p>
                      <p className="text-sm font-semibold">{ce.deposit.typicalAmount > 0 ? `₹${ce.deposit.typicalAmount.toLocaleString('en-IN')}` : 'None'}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{ce.deposit.note}</p>
                    </div>
                    <div className="rounded-xl border border-border/50 p-3">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground mb-1"><PiggyBank className="size-3" /> Move-in total</p>
                      <p className="text-sm font-semibold">₹{ce.moveIn.total.toLocaleString('en-IN')}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Deposit ₹{ce.moveIn.deposit.toLocaleString('en-IN')} + 1st month ₹{ce.moveIn.firstRent.toLocaleString('en-IN')} + ₹{ce.moveIn.oneTime} one-time</p>
                    </div>
                    <div className="rounded-xl border border-border/50 p-3">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground mb-1"><UtensilsCrossed className="size-3" /> Food</p>
                      <p className="text-sm font-semibold">{ce.monthlyExtras.food.included ? 'Included' : `~₹${ce.monthlyExtras.food.estimate.toLocaleString('en-IN')}/mo`}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{ce.monthlyExtras.food.note}</p>
                    </div>
                    <div className="rounded-xl border border-border/50 p-3">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground mb-1"><TrendingUp className="size-3" /> vs {ce.area} avg</p>
                      <p className={`text-sm font-semibold ${ce.benchmarks.vsAreaPct > 8 ? 'text-amber-600' : ce.benchmarks.vsAreaPct < -8 ? 'text-emerald-600' : 'text-foreground'}`}>
                        {ce.benchmarks.vsAreaPct >= 0 ? '+' : ''}{ce.benchmarks.vsAreaPct}%
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Area starts ~₹{ce.benchmarks.areaAvgFrom.toLocaleString('en-IN')} · city ~₹{ce.benchmarks.cityAvgFrom.toLocaleString('en-IN')}</p>
                    </div>
                  </div>

                  {/* Market drivers for the selected year */}
                  {estimateYear !== 'now' && (
                    <div className="mt-4 rounded-xl border border-border/50 bg-muted/30 p-3.5">
                      <p className="text-xs font-semibold mb-2">What moves {active.year} prices in Bangalore</p>
                      <ul className="space-y-1.5">
                        {ce.drivers.filter((d) => d.year.toString() === estimateYear).map((d) => (
                          <li key={d.text} className="flex items-start gap-2 text-[11px] text-foreground/85">
                            <TrendingUp className="mt-0.5 size-3 shrink-0 text-brand-teal" />
                            <span className="flex-1">{d.text}</span>
                            <span className="shrink-0 font-semibold text-muted-foreground">{d.impact}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Disclaimer + methodology */}
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3">
                    <p className="flex items-start gap-2 text-[11px] text-amber-900 leading-relaxed">
                      <Info className="mt-0.5 size-3.5 shrink-0" />
                      <span>{ce.disclaimer}</span>
                    </p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[10px] font-semibold text-amber-800 hover:underline">How we estimate (methodology)</summary>
                      <p className="mt-1.5 text-[10px] text-amber-800/90 leading-relaxed">{ce.methodology}</p>
                    </details>
                  </div>
                </>
              );
            })()}
          </section>
        )}

        {/* ---------------- Facilities ---------------- */}
        <section aria-label="Facilities" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-base font-semibold mb-3">Facilities &amp; Amenities</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {visibleFacilities.map((f) => {
              const Icon = FACILITY_ICON[f.icon] || Sparkles;
              return (
                <div key={f.label} className="flex items-center gap-2 rounded-xl border border-border/50 bg-background px-3 py-2.5">
                  <Icon className="size-4 text-brand-teal shrink-0" />
                  <span className="text-xs font-medium truncate">{f.label}</span>
                </div>
              );
            })}
          </div>
          {allFacilities.length > 10 && (
            <button
              onClick={() => setShowAllFacilities(!showAllFacilities)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-teal hover:underline"
            >
              {showAllFacilities ? 'Show less' : `Show all ${allFacilities.length} amenities`}
              <ChevronDown className={`size-3.5 transition-transform ${showAllFacilities ? 'rotate-180' : ''}`} />
            </button>
          )}
          {/* Benefits */}
          <div className="mt-4 rounded-xl bg-brand-teal/5 border border-brand-teal/20 p-3.5">
            <p className="text-xs font-semibold text-brand-teal mb-1.5">StayEg benefits</p>
            <ul className="space-y-1">
              {enrichment.benefits.map((b) => (
                <li key={b} className="flex items-start gap-1.5 text-xs text-foreground/80"><BadgeCheck className="size-3.5 mt-0.5 shrink-0 text-brand-teal" />{b}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------------- Food ---------------- */}
        <section aria-label="Food" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-base font-semibold mb-3 flex items-center gap-2"><UtensilsCrossed className="size-4 text-brand-teal" /> Food &amp; Dining</h2>
          <div className="grid @2xl:grid-cols-3 gap-3">
            <div className="rounded-xl border border-border/50 p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Type</p>
              <p className="text-sm font-medium">{enrichment.food.type}</p>
            </div>
            <div className="rounded-xl border border-border/50 p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Timings</p>
              <p className="text-sm font-medium">{enrichment.food.timings}</p>
            </div>
            <div className="rounded-xl border border-border/50 p-3">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Cuisine</p>
              <p className="text-sm font-medium">{enrichment.food.cuisine}</p>
            </div>
          </div>
        </section>

        {/* ---------------- Nearby & Location ---------------- */}
        <section aria-label="Location and nearby" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-base font-semibold mb-3">Location &amp; Nearby</h2>
          <div className="grid @2xl:grid-cols-2 gap-4">
            {/* Google Maps embed */}
            <div className="overflow-hidden rounded-xl border border-border/50 min-h-[240px]">
              <iframe
                title={`Google Map — ${listing.name}, ${listing.area || 'Bangalore'}`}
                src={mapSrc}
                width="100%"
                height="260"
                style={{ border: 0 }}
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div className="space-y-2.5">
              <div className="flex items-start gap-2 rounded-xl border border-border/50 p-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-teal" />
                <div>
                  <p className="text-xs font-semibold">Full address</p>
                  <p className="text-xs text-muted-foreground">{listing.address || '—'}, {listing.area}, {enrichment.city}</p>
                </div>
              </div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Top places nearby</p>
              <ul className="space-y-2">
                {enrichment.topPlaces.map((p) => {
                  const Icon = PLACE_ICON[p.type] || Landmark;
                  return (
                    <li key={p.name} className="flex items-center gap-2.5 rounded-xl border border-border/50 p-2.5">
                      <div className="rounded-lg bg-brand-teal/10 p-1.5"><Icon className="size-3.5 text-brand-teal" /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{p.name}</p>
                        <p className="text-[10px] text-muted-foreground">{p.type.toLowerCase()}</p>
                      </div>
                      <span className="text-xs font-semibold text-brand-teal">{p.distanceKm} km</span>
                    </li>
                  );
                })}
              </ul>
              <Button asChild variant="outline" size="sm" className="w-full gap-2">
                <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
                  <Navigation className="size-3.5" /> Get directions on Google Maps
                </a>
              </Button>
            </div>
          </div>
          {/* All nearby */}
          <div className="mt-4 grid grid-cols-1 @2xl:grid-cols-2 gap-2">
            {enrichment.nearbyPlaces.map((p) => {
              const Icon = PLACE_ICON[p.type] || Landmark;
              return (
                <div key={p.name} className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
                  <Icon className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="text-xs flex-1 truncate">{p.name}</span>
                  <span className="text-[10px] font-semibold text-muted-foreground">{p.distanceKm} km</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---------------- Reviews ---------------- */}
        <section aria-label="Reviews" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold">Reviews</h2>
            <Button size="sm" variant="outline" onClick={() => setReviewOpen(true)} className="gap-1.5">
              <MessageSquareQuote className="size-3.5" /> {data.myReview ? 'Update your review' : 'Write a review'}
            </Button>
          </div>
          {overallRating.avg > 0 && (
            <div className="mb-4 flex items-center gap-4 rounded-xl bg-muted/40 p-3.5">
              <div className="text-center">
                <p className="text-2xl font-bold text-foreground">{overallRating.avg.toFixed(1)}</p>
                <div className="flex items-center gap-0.5">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`size-3 ${i < Math.round(overallRating.avg) ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} />
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">{overallRating.count.toLocaleString('en-IN')} reviews</p>
              </div>
              <div className="flex-1 space-y-1">
                {[5, 4, 3, 2, 1].map((star) => {
                  const c = data.reviews.filter((r) => Math.round(r.rating) === star).length;
                  const pct = data.reviews.length > 0 ? Math.round((c / data.reviews.length) * 100) : star === 5 ? 68 : star === 4 ? 22 : 4;
                  return (
                    <div key={star} className="flex items-center gap-2">
                      <span className="text-[10px] w-3 text-muted-foreground">{star}★</span>
                      <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-brand-teal" style={{ width: `${pct}%` }} /></div>
                      <span className="text-[10px] w-6 text-right text-muted-foreground">{c}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {data.reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">No StayEg member reviews yet. Public rating: {listing.rating > 0 ? `${listing.rating.toFixed(1)} from ${listing.reviews.toLocaleString('en-IN')} guest reviews` : 'not available'}.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setReviewOpen(true)}>Be the first to review</Button>
            </div>
          ) : (
            <ul className="space-y-3">
              {data.reviews.map((r) => (
                <li key={r.id} className="rounded-xl border border-border/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="rounded-full bg-brand-teal/10 size-8 flex items-center justify-center text-xs font-bold text-brand-teal">{(r.userName || 'S').slice(0, 1).toUpperCase()}</div>
                      <div>
                        <p className="text-xs font-semibold">{r.userName}</p>
                        <div className="flex gap-0.5">
                          {[...Array(5)].map((_, i) => <Star key={i} className={`size-2.5 ${i < Math.round(r.rating) ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} />)}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-muted-foreground">{new Date(r.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
                  </div>
                  {r.title && <p className="mt-2 text-xs font-semibold">{r.title}</p>}
                  {r.body && <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{r.body}</p>}
                  <button onClick={() => markHelpful(r.id)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-brand-teal hover:underline">
                    <Sparkles className="size-3" /> Helpful ({r.helpfulCount})
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---------------- Rules & Terms ---------------- */}
        <section aria-label="House rules and terms" className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-base font-semibold mb-1">House Rules &amp; Terms of Stay</h2>
          <p className="text-xs text-muted-foreground mb-3">Standard StayEg community terms applied to this property. The owner confirms final rules after verification.</p>
          <ol className="space-y-2">
            {enrichment.houseRules.map((rule, i) => (
              <li key={rule} className="flex items-start gap-2.5 text-sm text-foreground/85">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-teal/10 text-[10px] font-bold text-brand-teal">{i + 1}</span>
                {rule}
              </li>
            ))}
          </ol>
          <div className="mt-4 grid @2xl:grid-cols-3 gap-3">
            <div className="rounded-xl bg-muted/40 p-3"><p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Notice period</p><p className="text-sm font-semibold">{enrichment.noticePeriodDays} days</p></div>
            <div className="rounded-xl bg-muted/40 p-3"><p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Minimum stay</p><p className="text-sm font-semibold">{enrichment.minStayMonths} month(s)</p></div>
            <div className="rounded-xl bg-muted/40 p-3"><p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Languages</p><p className="text-sm font-semibold">{enrichment.languages.join(', ')}</p></div>
          </div>
          <button onClick={() => setCurrentView('TERMS')} className="mt-3 text-xs font-semibold text-brand-teal hover:underline">Read full StayEg Terms &amp; Conditions →</button>
        </section>

        {/* ---------------- Similar PGs ---------------- */}
        {data.similar.length > 0 && (
          <section aria-label="Similar PGs">
            <h2 className="text-base font-semibold mb-3">Similar PGs in {listing.area}</h2>
            <div className="grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-4">
              {data.similar.slice(0, 3).map((s, i) => (
                <DirectoryCard
                  key={s.id}
                  listing={s}
                  index={i}
                  onOpen={(l) => {
                    setSelectedDirectoryId(l.id);
                    // The load() effect re-runs automatically when selectedDirectoryId
                    // changes — do NOT call the stale closure here.
                    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {/* ---------------- Owner claim: Take Control / Verify ---------------- */}
        {listing.isVerified ? (
          <section aria-label="Owner of this PG" className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 md:p-6 flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <BadgeCheck className="size-8 text-emerald-600 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold">This listing is owner-verified</p>
              <p className="text-xs text-muted-foreground">The PG owner manages this listing on StayEg. Rent, availability and rules shown here are owner-confirmed.</p>
            </div>
          </section>
        ) : (
          <section aria-label="Own this PG" className="rounded-2xl border border-dashed border-brand-teal/40 bg-brand-teal/5 p-4 md:p-6 text-center">
            <p className="text-sm font-semibold">Do you own this PG? Take control of it.</p>
            <p className="mt-1 text-xs text-muted-foreground max-w-xl mx-auto">
              Claim this listing to get the Verified badge, publish real rent, photos and availability,
              and receive tenant enquiries directly — no brokerage. Our team verifies your ownership within 2–3 working days.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => { setClaimResult(null); setClaimOpen(true); }}>
                <KeyRound className="size-3.5 mr-1.5" /> Take Control of this PG
              </Button>
              <Button size="sm" variant="outline" onClick={() => { setClaimResult(null); setClaimOpen(true); }}>
                Verify your listing
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setCurrentView('OWNER_CLAIM')} className="text-xs">
                Own a different PG? Find it here →
              </Button>
            </div>
          </section>
        )}
      </div>

      {/* ---------------- Sticky CTA bar ---------------- */}
      <div className="fixed bottom-14 md:bottom-0 left-0 right-0 z-30 border-t border-border/60 bg-background/95 backdrop-blur-md px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] text-muted-foreground">Starting from (est.)</p>
            <p className="text-base font-bold truncate">
              ₹{enrichment.priceFrom.toLocaleString('en-IN')}<span className="text-[10px] font-normal text-muted-foreground">/month</span>
            </p>
            {priceFrom2026Estimate !== null && (
              <p className="flex items-center gap-0.5 text-[10px] text-amber-700">
                <TrendingUp className="size-2.5" />
                2026 est. ₹{priceFrom2026Estimate.toLocaleString('en-IN')}
              </p>
            )}
          </div>
          {listing.phone && (
            <Button asChild variant="outline" size="sm" className="gap-1.5 shrink-0">
              <a href={`tel:${listing.phone.replace(/\s/g, '')}`} aria-label={`Call owner at ${listing.phone}`}><Phone className="size-4" /> Call owner</a>
            </Button>
          )}
          {myInterestState ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600">
                {myInterestState.type === 'BOOKING' ? 'Booking requested' : myInterestState.type === 'VISIT' ? 'Visit requested' : 'Interested'}
              </span>
              <Button size="sm" className="gap-1.5" onClick={() => openFreeBooking()}>
                <Zap className="size-4" /> Book FREE
              </Button>
            </div>
          ) : (
            <div className="flex gap-2 shrink-0">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openInterest('VISIT')}><CalendarClock className="size-4" /> Visit</Button>
              <Button size="sm" className="gap-1.5 bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={() => openFreeBooking()}>
                <Zap className="size-4" /> Book FREE
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* ---------------- FREE booking dialog (real booking, ₹0) ---------------- */}
      <Dialog open={bookingOpen} onOpenChange={(open) => { setBookingOpen(open); if (!open) setBookingResult(null); }}>
        <DialogContent className="max-w-md rounded-2xl">
          {bookingResult ? (
            /* ── SUCCESS STATE ── */
            <div className="text-center py-2">
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-emerald-100"
              >
                <PartyPopper className="size-8 text-emerald-600" />
              </motion.div>
              <h3 className="text-lg font-bold">Booking Confirmed!</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Your FREE booking at <span className="font-semibold text-foreground">{bookingResult.pgName}</span> is locked in.
              </p>

              <div className="mt-4 rounded-xl border border-border/60 bg-muted/40 p-3 text-left space-y-2">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Booking ID</span><span className="font-mono font-semibold text-xs">{bookingResult.bookingId.slice(0, 12).toUpperCase()}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Room</span><span className="font-semibold">{bookingResult.sharingLabel} · Bed #{bookingResult.bedNumber}{bookingResult.roomCode ? ` · ${bookingResult.roomCode}` : ''}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Move-in</span><span className="font-semibold">{new Date(bookingResult.moveInDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Monthly rent</span><span className="font-semibold">₹{bookingResult.monthlyRent.toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between text-sm border-t border-border/50 pt-2"><span className="text-muted-foreground">You paid now</span><span className="font-bold text-emerald-600">₹0 — FREE</span></div>
              </div>

              <p className="mt-3 text-[11px] text-muted-foreground">
                StayEg charges zero brokerage and zero booking fee. Settle rent & deposit directly with the PG at move-in. The PG will confirm your slot shortly.
              </p>

              <div className="mt-4 flex flex-col gap-2">
                <Button
                  className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"
                  onClick={() => { setBookingOpen(false); setCurrentView('TENANT_MY_STAY'); }}
                >
                  <BedDouble className="size-4 mr-1.5" /> View in My Stay
                </Button>
                <Button variant="outline" className="w-full" onClick={() => { setBookingOpen(false); setBookingResult(null); }}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            /* ── BOOKING FORM ── */
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Zap className="size-4 text-brand-teal" /> Book FREE — {listing.name}
                </DialogTitle>
                <DialogDescription>
                  {listing.area} · ₹0 booking fee · ₹0 brokerage. Reserve your bed now, settle rent directly with the PG at move-in.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label htmlFor="b-name">Your name</Label><Input id="b-name" value={iName} onChange={(e) => setIName(e.target.value)} placeholder="Full name" /></div>
                  <div className="space-y-1.5"><Label htmlFor="b-phone">Phone</Label><Input id="b-phone" value={iPhone} onChange={(e) => setIPhone(e.target.value)} placeholder="10-digit mobile" inputMode="tel" /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="b-date">Move-in date</Label>
                    <Input id="b-date" type="date" value={bDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setBDate(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Room type</Label>
                    <Select value={bSharing} onValueChange={setBSharing}>
                      <SelectTrigger aria-label="Room type"><SelectValue placeholder="Any (cheapest)" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ANY">Any (cheapest available)</SelectItem>
                        {enrichment.roomOptions.map((r) => <SelectItem key={r.sharing} value={r.sharing}>{r.label} — ₹{r.price.toLocaleString('en-IN')}/mo</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5"><Label htmlFor="b-msg">Message (optional)</Label><Textarea id="b-msg" value={iMsg} onChange={(e) => setIMsg(e.target.value)} placeholder="Anything the PG should know…" rows={2} /></div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 space-y-1">
                  <p className="flex items-center gap-1.5 font-semibold"><Check className="size-3.5" /> What happens next</p>
                  <p>1. Your bed is reserved instantly (free).</p>
                  <p>2. The PG confirms your slot & shares move-in details.</p>
                  <p>3. Pay rent & deposit directly to the PG at move-in — no StayEg charges, ever.</p>
                </div>

                <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={submitFreeBooking} disabled={bSubmitting}>
                  {bSubmitting ? 'Reserving your bed…' : 'Confirm FREE booking — ₹0'}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ---------------- Interest dialog ---------------- */}
      <Dialog open={interestOpen} onOpenChange={setInterestOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {interestType === 'BOOKING' ? 'Request booking' : interestType === 'VISIT' ? 'Request a visit' : 'Show interest'}
            </DialogTitle>
            <DialogDescription>
              {listing.name} · {listing.area}. StayEg will connect you with the owner once verification completes. No brokerage.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="i-name">Your name</Label><Input id="i-name" value={iName} onChange={(e) => setIName(e.target.value)} placeholder="Full name" /></div>
              <div className="space-y-1.5"><Label htmlFor="i-phone">Phone</Label><Input id="i-phone" value={iPhone} onChange={(e) => setIPhone(e.target.value)} placeholder="10-digit mobile" inputMode="tel" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="i-date">Move-in date</Label><Input id="i-date" type="date" value={iDate} onChange={(e) => setIDate(e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Preferred sharing</Label>
                <Select value={iSharing} onValueChange={setISharing}>
                  <SelectTrigger aria-label="Preferred sharing"><SelectValue placeholder="Any" /></SelectTrigger>
                  <SelectContent>
                    {enrichment.roomOptions.map((r) => <SelectItem key={r.sharing} value={r.sharing}>{r.label} — ₹{r.price.toLocaleString('en-IN')}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="i-msg">Message (optional)</Label><Textarea id="i-msg" value={iMsg} onChange={(e) => setIMsg(e.target.value)} placeholder="Anything the owner should know…" rows={2} /></div>
            <Button className="w-full" onClick={submitInterest} disabled={submitting}>
              {submitting ? 'Sending…' : interestType === 'BOOKING' ? 'Send booking request' : interestType === 'VISIT' ? 'Send visit request' : 'Record my interest'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------------- Review dialog ---------------- */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Review {listing.name}</DialogTitle>
            <DialogDescription>Share your experience to help other tenants. Reviews are shown with your name.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Rating</Label>
              <div className="flex gap-1.5" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} type="button" onClick={() => setRRating(s)} aria-label={`${s} star`} className="rounded-lg border border-border/60 p-2 transition-colors" style={{ backgroundColor: s <= rRating ? 'rgba(20,184,166,0.12)' : undefined }}>
                    <Star className={`size-5 ${s <= rRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/50'}`} />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="r-title">Title</Label><Input id="r-title" value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="Summarise your stay" maxLength={120} /></div>
            <div className="space-y-1.5"><Label htmlFor="r-body">Your review</Label><Textarea id="r-body" value={rBody} onChange={(e) => setRBody(e.target.value)} placeholder="Room quality, food, staff, safety, value for money…" rows={4} maxLength={1200} /></div>
            <Button className="w-full" onClick={submitReview} disabled={rSubmitting}>{rSubmitting ? 'Submitting…' : data.myReview ? 'Update review' : 'Submit review'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------------- Claim dialog: simple owner form ---------------- */}
      <Dialog open={claimOpen} onOpenChange={setClaimOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Take Control of this PG</DialogTitle>
            <DialogDescription>
              Simple one-step claim — just your name and phone. The StayEg team verifies ownership
              (quick confirmation call) and flips this listing to Verified within 2–3 working days. No account needed.
            </DialogDescription>
          </DialogHeader>
          {claimResult ? (
            <div className="space-y-3 text-center py-2">
              <BadgeCheck className="mx-auto size-10 text-brand-teal" />
              <p className="text-sm text-foreground/90">{claimResult}</p>
              <Button className="w-full" onClick={() => setClaimOpen(false)}>Done</Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="rounded-xl bg-muted/50 border border-border/60 px-3 py-2.5 text-xs">
                <p className="font-semibold">{listing.name}</p>
                <p className="text-muted-foreground">{listing.area}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="c-name">Owner name *</Label><Input id="c-name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Full name" /></div>
                <div className="space-y-1.5"><Label htmlFor="c-phone">Phone *</Label><Input id="c-phone" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="10-digit mobile" inputMode="tel" /></div>
              </div>
              <div className="space-y-1.5">
                <Label>Your relation to this PG</Label>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Relation to this PG">
                  {([['OWNER', 'Owner'], ['MANAGER', 'Manager'], ['RELATIVE', 'Family']] as const).map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={cRole === v}
                      onClick={() => setCRole(v)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${cRole === v ? 'border-brand-teal bg-brand-teal/10 text-brand-teal' : 'border-border/60 text-muted-foreground hover:border-brand-teal/40'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-code">Owner code (optional — faster verification)</Label>
                <Input id="c-code" value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="STG-XXXXXXXXXXXX" className="font-mono" />
                <p className="text-[11px] text-muted-foreground">Received via onboarding SMS/letter. Everyone else is verified with a quick phone call.</p>
              </div>
              <Button className="w-full" onClick={submitClaim} disabled={submitting}>{submitting ? 'Submitting…' : 'Take Control — submit claim'}</Button>
              <p className="text-[11px] text-muted-foreground text-center">Not the owner? Know one? Share this page — owners can claim even without an account, or open the <button onClick={() => { setClaimOpen(false); setCurrentView('OWNER_CLAIM'); }} className="text-brand-teal font-semibold hover:underline">Take Control page</button>.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Spacer to clear mobile bottom nav + sticky bar */}
      <div className="h-2" />
    </div>
  );
}
