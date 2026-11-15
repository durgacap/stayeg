'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, Star, MapPin, Building2, ShieldCheck, ShieldAlert,
  Phone, ExternalLink, SlidersHorizontal, RotateCcw, FilterX,
  Loader2, Info, BedDouble, CheckCircle2, Send, User as UserIcon,
  Mail as MailIcon, FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useAppStore } from '@/store/use-app-store';
import { isDemoMode } from '@/lib/api-client';
import { getDemoPGs } from '@/lib/demo-data';
import { staggerContainer, staggerItem } from '@/lib/animations';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface DirectoryListing {
  id: string;
  name: string;
  area: string;
  address: string;
  category: string;
  phone: string;
  rating: number;
  reviews: number;
  mapsLink: string | null;
  directoryStatus: string;
  isVerified: boolean;
  verificationRequested: boolean;
  source: 'DIRECTORY';
}

interface DirectoryFacets {
  areas: string[];
  categories: string[];
  total: number;
}

interface DirectoryResponse {
  listings: DirectoryListing[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  facets?: DirectoryFacets;
}

const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: 'rating', label: 'Top Rated' },
  { value: 'reviews', label: 'Most Reviewed' },
  { value: 'name', label: 'A to Z' },
  { value: 'area', label: 'By Area' },
];

const RATING_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 3, label: '3.0+' },
  { value: 3.5, label: '3.5+' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
];

function statusChip(listing: DirectoryListing) {
  if (listing.isVerified) {
    return (
      <Badge className="bg-brand-teal text-white text-[10px] px-1.5 py-0.5 border-0 gap-1">
        <ShieldCheck className="size-3" /> Verified
      </Badge>
    );
  }
  if (listing.verificationRequested) {
    return (
      <Badge className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 border-0 gap-1">
        <ShieldAlert className="size-3" /> Verification Requested
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px] px-1.5 py-0.5 gap-1">
      <ShieldAlert className="size-3" /> Unverified listing
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Listing Card
// ---------------------------------------------------------------------------
function ListingCard({ listing, onSelect }: { listing: DirectoryListing; onSelect: () => void }) {
  return (
    <motion.div whileTap={{ scale: 0.98 }} className="cursor-pointer" onClick={onSelect}>
      <div className="overflow-hidden rounded-2xl bg-card border border-border/50 shadow-sm hover:shadow-lg transition-all">
        {/* Stylized header (directory listings have no photos) */}
        <div className="relative h-24 bg-gradient-to-br from-brand-deep/[0.08] via-brand-teal/[0.12] to-brand-teal/[0.06]">
          <div className="absolute inset-0 flex items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center shadow-md shadow-brand-teal/20">
                <Building2 className="size-5 text-white" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-brand-teal uppercase tracking-wider">{listing.category}</p>
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <MapPin className="size-3" /> {listing.area || 'Bangalore'}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1 bg-white/90 backdrop-blur-sm rounded-lg px-2 py-1 shadow-sm">
                <Star className="size-3.5 text-amber-500 fill-amber-500" />
                <span className="text-xs font-bold text-foreground">
                  {listing.rating > 0 ? listing.rating.toFixed(1) : 'New'}
                </span>
              </div>
              {listing.reviews > 0 && (
                <span className="text-[10px] text-muted-foreground">{listing.reviews} reviews</span>
              )}
            </div>
          </div>
          <div className="absolute top-2.5 left-2.5">{statusChip(listing)}</div>
        </div>

        {/* Content */}
        <div className="p-3.5 space-y-2">
          <h3 className="font-semibold text-sm text-foreground leading-tight line-clamp-1">{listing.name}</h3>
          <p className="text-[11px] text-muted-foreground line-clamp-1 flex items-start gap-1">
            <MapPin className="size-3 mt-0.5 shrink-0" />
            <span className="line-clamp-1">{listing.address || listing.area}</span>
          </p>
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <BedDouble className="size-3.5 text-brand-teal" />
              PG accommodation
            </div>
            <span className="text-[11px] font-medium text-brand-teal">View details →</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Owner Verification Request Dialog
// ---------------------------------------------------------------------------
function VerificationRequestDialog({
  open,
  onOpenChange,
  presetListing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presetListing?: DirectoryListing | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        {/* Inner form re-mounts on every open, so state resets automatically */}
        <VerificationRequestForm presetListing={presetListing} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function VerificationRequestForm({
  presetListing,
  onClose,
}: {
  presetListing?: DirectoryListing | null;
  onClose: () => void;
}) {
  const { showToast } = useAppStore();
  const [requesterName, setRequesterName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pgName, setPgName] = useState(presetListing?.name || '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (requesterName.trim().length < 2) { setError('Please enter your full name'); return; }
    if (phone.replace(/\D/g, '').length !== 10) { setError('Enter a valid 10-digit mobile number'); return; }
    if (pgName.trim().length < 2) { setError('Please enter your PG / property name'); return; }

    setSubmitting(true);
    try {
      const res = await fetch('/api/verification-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterName: requesterName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          pgName: pgName.trim(),
          pgDirectoryId: presetListing?.id || undefined,
          city: presetListing?.area || undefined,
          message: message.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDone(true);
        showToast('Verification request submitted!');
      } else {
        setError(data.error || 'Could not submit your request. Please try again.');
      }
    } catch {
      setError('Network error — please try again.');
    }
    setSubmitting(false);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-left">
          <ShieldCheck className="size-5 text-brand-teal" />
          Get your PG verified
        </DialogTitle>
        <DialogDescription className="text-left">
          Verified PGs get a trust badge, rank higher in search, and attract 3x more tenant enquiries.
          The StayEg team physically verifies every property before awarding the badge.
        </DialogDescription>
      </DialogHeader>

        {done ? (
          <div className="py-6 flex flex-col items-center text-center space-y-3">
            <div className="size-14 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="size-7 text-green-600" />
            </div>
            <h3 className="font-semibold text-foreground">Request received!</h3>
            <p className="text-sm text-muted-foreground max-w-[280px]">
              The StayEg team will contact you within 24–48 hours to schedule the verification visit.
            </p>
            <Button className="mt-2 rounded-xl bg-brand-teal hover:bg-brand-deep text-white" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-3.5 pb-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Your name *</Label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input value={requesterName} onChange={(e) => setRequesterName(e.target.value)} placeholder="PG owner / manager name" className="pl-10 h-11 rounded-xl" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Mobile number *</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="98765 43210"
                  className="pl-10 h-11 rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Email (optional)</Label>
              <div className="relative">
                <MailIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="pl-10 h-11 rounded-xl" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">PG / property name *</Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input value={pgName} onChange={(e) => setPgName(e.target.value)} placeholder="e.g. Sri Sai Residency" className="pl-10 h-11 rounded-xl" />
              </div>
              {presetListing && (
                <p className="text-[10px] text-muted-foreground">Linked to the directory listing: {presetListing.name}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Message (optional)</Label>
              <div className="relative">
                <FileText className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your PG — number of rooms, location, amenities..."
                  className="pl-10 min-h-[70px] rounded-xl resize-none"
                  rows={2}
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
            )}

            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold"
            >
              {submitting ? (
                <><Loader2 className="size-4 animate-spin mr-1.5" /> Submitting...</>
              ) : (
                <><Send className="size-4 mr-1.5" /> Request verification</>
              )}
            </Button>
            <p className="text-[10px] text-muted-foreground text-center">
              Free for the first 10 verified PGs in every area. No payment needed to request.
            </p>
          </div>
        )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Directory Detail Sheet
// ---------------------------------------------------------------------------
function ListingDetailSheet({
  listing,
  onClose,
  onRequestVerification,
}: {
  listing: DirectoryListing | null;
  onClose: () => void;
  onRequestVerification: (l: DirectoryListing) => void;
}) {
  return (
    <Sheet open={!!listing} onOpenChange={(v) => { if (!v) onClose(); }}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 overflow-y-auto">
        {listing && (
          <>
            <SheetHeader className="p-5 pb-3 bg-gradient-to-br from-brand-deep/[0.06] to-brand-teal/[0.1]">
              <SheetDescription className="sr-only">Listing details</SheetDescription>
              <div className="flex items-start justify-between gap-2">
                <div>
                  {statusChip(listing)}
                  <SheetTitle className="text-left text-lg font-bold mt-2 leading-snug">{listing.name}</SheetTitle>
                  <p className="text-xs text-muted-foreground mt-1">{listing.category}</p>
                </div>
                <div className="flex flex-col items-center bg-white/90 rounded-xl px-3 py-2 shadow-sm shrink-0">
                  <div className="flex items-center gap-1">
                    <Star className="size-4 text-amber-500 fill-amber-500" />
                    <span className="text-base font-bold">{listing.rating > 0 ? listing.rating.toFixed(1) : '—'}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">{listing.reviews} reviews</span>
                </div>
              </div>
            </SheetHeader>

            <div className="px-5 pb-6 space-y-4">
              {/* Address */}
              <div className="rounded-xl border border-border/60 p-3.5 space-y-2">
                <div className="flex items-start gap-2">
                  <MapPin className="size-4 text-brand-teal mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-foreground">Address</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{listing.address || 'Not available'}</p>
                    <p className="text-xs text-muted-foreground">Area: {listing.area || '—'}</p>
                  </div>
                </div>
                {listing.mapsLink && (
                  <a
                    href="https://maps.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-teal hover:text-brand-deep"
                  >
                    <ExternalLink className="size-3" /> Open in Google Maps
                  </a>
                )}
              </div>

              {/* Contact */}
              <div className="rounded-xl border border-border/60 p-3.5">
                <p className="text-xs font-semibold text-foreground mb-2">Contact</p>
                {listing.phone ? (
                  <a href={`tel:${listing.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 text-sm font-medium text-brand-teal">
                    <span className="size-9 rounded-xl bg-brand-teal/10 flex items-center justify-center">
                      <Phone className="size-4" />
                    </span>
                    {listing.phone}
                    <span className="text-[10px] text-muted-foreground ml-1">(owner — call directly)</span>
                  </a>
                ) : (
                  <p className="text-xs text-muted-foreground">No public phone number on this listing. Visit the address or check Google Maps.</p>
                )}
              </div>

              {/* Unverified explainer */}
              {!listing.isVerified && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex gap-2.5">
                  <Info className="size-4 text-amber-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-amber-800">This listing is not verified by StayEg</p>
                    <p className="text-[11px] text-amber-700/90 mt-1 leading-relaxed">
                      Details are sourced from public directories and may be outdated. Always visit the PG in person,
                      confirm rent & deposit terms, and never pay any advance before seeing the room.
                    </p>
                    <button
                      onClick={() => onRequestVerification(listing)}
                      className="mt-2 text-[11px] font-semibold text-brand-teal hover:text-brand-deep underline underline-offset-2"
                    >
                      Own this PG? Request verification →
                    </button>
                  </div>
                </div>
              )}

              {/* What verification means */}
              <div className="rounded-xl border border-border/60 p-3.5 bg-muted/30">
                <p className="text-xs font-semibold text-foreground mb-1.5">What does &quot;Verified&quot; mean?</p>
                <ul className="text-[11px] text-muted-foreground space-y-1">
                  <li className="flex items-start gap-1.5"><ShieldCheck className="size-3 text-brand-teal mt-0.5 shrink-0" /> StayEg team physically visits the property</li>
                  <li className="flex items-start gap-1.5"><ShieldCheck className="size-3 text-brand-teal mt-0.5 shrink-0" /> Photos, rent and owner identity are confirmed</li>
                  <li className="flex items-start gap-1.5"><ShieldCheck className="size-3 text-brand-teal mt-0.5 shrink-0" /> Verified PGs can accept in-app bookings</li>
                </ul>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export default function TenantExplore() {
  const { setCurrentView, setSelectedPG } = useAppStore();
  const demo = isDemoMode();

  /* ── data state ── */
  const [loading, setLoading] = useState(!demo);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listings, setListings] = useState<DirectoryListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [facets, setFacets] = useState<DirectoryFacets | null>(null);
  const [error, setError] = useState('');

  /* ── filter state ── */
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [area, setArea] = useState('');
  const [category, setCategory] = useState('');
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('rating');
  const [filterOpen, setFilterOpen] = useState(false);

  /* ── local sheet state ── */
  const [localCategory, setLocalCategory] = useState('');
  const [localMinRating, setLocalMinRating] = useState(0);
  const [localSortBy, setLocalSortBy] = useState('rating');

  /* ── detail & verification ── */
  const [detailListing, setDetailListing] = useState<DirectoryListing | null>(null);
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [verifyPreset, setVerifyPreset] = useState<DirectoryListing | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const firstLoadRef = useRef(true);

  /* Debounce search */
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  /* Fetch directory page */
  const fetchPage = useCallback(async (targetPage: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else if (targetPage === 1) setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(PAGE_SIZE),
        sortBy,
        facets: 'true',
      });
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
      if (area) params.set('area', area);
      if (category) params.set('category', category);
      if (minRating > 0) params.set('minRating', String(minRating));

      const res = await fetch(`/api/pg-directory?${params.toString()}`);
      const data: DirectoryResponse & { error?: string } = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Failed to load listings');

      setListings((prev) => (append ? [...prev, ...data.listings] : data.listings));
      setTotal(data.total);
      setPage(data.page);
      setPages(data.pages);
      if (data.facets) setFacets(data.facets);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load listings');
      if (!append) setListings([]);
    }
    setLoading(false);
    setLoadingMore(false);
    firstLoadRef.current = false;
  }, [debouncedQuery, area, category, minRating, sortBy]);

  /* Trigger fetch on filter change */
  useEffect(() => {
    if (demo) return;
    fetchPage(1, false);
  }, [demo, fetchPage]);

  /* Demo mode data (pure derivation — no effect needed) */
  const demoListings = useMemo<DirectoryListing[]>(() => {
    if (!demo) return [];
    return (getDemoPGs() as unknown as Array<Record<string, unknown>>).map((pg) => ({
      id: String(pg.id),
      name: String(pg.name),
      area: String(pg.city || ''),
      address: String(pg.address || ''),
      category: 'Verified PG',
      phone: '',
      rating: Number(pg.rating || 0),
      reviews: Number(pg.total_reviews || 0),
      mapsLink: null,
      directoryStatus: 'VERIFIED',
      isVerified: !!pg.is_verified,
      verificationRequested: false,
      source: 'DIRECTORY' as const,
    }));
  }, [demo]);

  const displayed: DirectoryListing[] = demo
    ? demoListings.filter((l) => {
        const q = searchQuery.toLowerCase();
        if (q && !l.name.toLowerCase().includes(q) && !l.address.toLowerCase().includes(q)) return false;
        if (minRating > 0 && l.rating < minRating) return false;
        return true;
      })
    : listings;

  const applyFilters = useCallback(() => {
    setCategory(localCategory);
    setMinRating(localMinRating);
    setSortBy(localSortBy);
    setFilterOpen(false);
  }, [localCategory, localMinRating, localSortBy]);

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setDebouncedQuery('');
    setArea('');
    setCategory('');
    setMinRating(0);
    setSortBy('rating');
    setLocalCategory('');
    setLocalMinRating(0);
    setLocalSortBy('rating');
    setFilterOpen(false);
  }, []);

  const hasActiveFilters = !!searchQuery || !!area || !!category || minRating > 0 || sortBy !== 'rating';

  const openVerification = useCallback((l: DirectoryListing | null) => {
    setVerifyPreset(l);
    setDetailListing(null);
    setVerifyDialogOpen(true);
  }, []);

  const handleDemoSelect = useCallback(
    (l: DirectoryListing) => {
      const demoPG = getDemoPGs().find((p) => p.id === l.id);
      if (demoPG) {
        setSelectedPG(demoPG as unknown as Record<string, unknown> & { id: string });
        setCurrentView('PG_DETAIL');
      }
    },
    [setSelectedPG, setCurrentView]
  );

  const areaChips = useMemo(() => (facets?.areas || []).slice(0, 8), [facets]);

  // ---------------------------------------------------------------------------
  // Render: Loading
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="px-4 pt-4 pb-24 space-y-4">
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="flex gap-2">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-8 w-20 rounded-full" />)}
        </div>
        {[...Array(3)].map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-4 w-3/4 rounded" />
            <Skeleton className="h-3 w-1/2 rounded" />
          </div>
        ))}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="px-4 pt-4 pb-24 space-y-4">
      {/* ---- Search Bar ---- */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder={`Search ${total.toLocaleString('en-IN')} listings by name or area...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-9 h-10 rounded-xl border-border/60 bg-muted/30 focus:bg-background transition-colors text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => { setSearchQuery(''); setDebouncedQuery(''); }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          className={`h-10 w-10 rounded-xl shrink-0 ${hasActiveFilters ? 'border-brand-teal bg-brand-teal/5 text-brand-teal' : ''}`}
          onClick={() => setFilterOpen(true)}
          aria-label="Filters"
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      </motion.div>

      {/* ---- Verification info banner ---- */}
      {!demo && !bannerDismissed && (
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-3.5 flex gap-2.5">
          <Info className="size-4 text-amber-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-amber-800">
              {total > 0 ? `${total.toLocaleString('en-IN')} open listings` : 'Open listings'} — not verified yet
            </p>
            <p className="text-[11px] text-amber-700/90 mt-0.5 leading-relaxed">
              These PGs come from public sources. Explore freely, contact owners directly, and visit before paying.
              PG owners can connect with us to get verified.
            </p>
            <div className="flex items-center gap-2 mt-2">
              <button
                onClick={() => openVerification(null)}
                className="text-[11px] font-semibold text-brand-teal hover:text-brand-deep bg-white/70 border border-brand-teal/30 rounded-full px-3 py-1.5 transition-colors"
              >
                <ShieldCheck className="size-3 inline mr-1 -mt-0.5" /> PG owner? Get verified
              </button>
              <button
                onClick={() => setBannerDismissed(true)}
                className="text-[11px] text-amber-700/80 hover:text-amber-900"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- Area chips ---- */}
      {!demo && areaChips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-4 px-4 scrollbar-none">
          <button
            onClick={() => setArea('')}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
              area === '' ? 'bg-brand-teal text-white shadow-sm' : 'bg-muted/60 text-muted-foreground hover:bg-muted'
            }`}
          >
            All areas
          </button>
          {areaChips.map((a) => (
            <button
              key={a}
              onClick={() => setArea(area === a ? '' : a)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                area === a ? 'bg-brand-teal text-white shadow-sm' : 'bg-muted/60 text-muted-foreground hover:bg-muted'
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      )}

      {/* ---- Sort chips ---- */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
        {SORT_OPTIONS.map((s) => (
          <button
            key={s.value}
            onClick={() => setSortBy(s.value)}
            className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-medium transition-all ${
              sortBy === s.value
                ? 'bg-brand-teal/10 text-brand-teal border border-brand-teal/30'
                : 'bg-transparent text-muted-foreground border border-transparent hover:bg-muted/50'
            }`}
          >
            {s.label}
          </button>
        ))}
        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            className="ml-auto shrink-0 flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3" /> Clear
          </button>
        )}
      </div>

      {/* ---- Results Header ---- */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-foreground">
          {demo ? displayed.length : total} listing{displayed.length !== 1 ? 's' : ''} found
        </h2>
        {!demo && area && (
          <Badge variant="outline" className="text-[10px] border-brand-teal/40 text-brand-teal gap-1">
            <MapPin className="size-3" /> {area}
            <button onClick={() => setArea('')} aria-label="Clear area filter"><X className="size-3" /></button>
          </Badge>
        )}
      </div>

      {/* ---- Listing Cards ---- */}
      <AnimatePresence mode="wait">
        {displayed.length > 0 ? (
          <motion.div key="results" variants={staggerContainer} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {displayed.map((listing) => (
              <motion.div key={listing.id} variants={staggerItem}>
                <ListingCard
                  listing={listing}
                  onSelect={() => {
                    if (demo) handleDemoSelect(listing);
                    else setDetailListing(listing);
                  }}
                />
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="py-12 flex flex-col items-center text-center"
          >
            <div className="size-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
              <FilterX className="size-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground">
              {error ? 'Could not load listings' : 'No listings found'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
              {error || 'Try a different search, area or filter — new listings are added regularly.'}
            </p>
            <Button variant="outline" size="sm" className="mt-3 h-8 text-xs rounded-lg" onClick={resetFilters}>
              <RotateCcw className="size-3 mr-1" /> Reset
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- Load More ---- */}
      {!demo && page < pages && displayed.length > 0 && (
        <div className="flex flex-col items-center gap-1.5 pt-1">
          <Button
            variant="outline"
            onClick={() => fetchPage(page + 1, true)}
            disabled={loadingMore}
            className="h-10 rounded-xl text-sm font-medium border-brand-teal/40 text-brand-teal hover:bg-brand-teal/5 min-w-[160px]"
          >
            {loadingMore ? <Loader2 className="size-4 animate-spin" /> : 'Load more listings'}
          </Button>
          <p className="text-[10px] text-muted-foreground">
            Showing {displayed.length} of {total.toLocaleString('en-IN')}
          </p>
        </div>
      )}

      {/* ---- Detail Sheet ---- */}
      <ListingDetailSheet
        listing={detailListing}
        onClose={() => setDetailListing(null)}
        onRequestVerification={openVerification}
      />

      {/* ---- Verification Request Dialog ---- */}
      <VerificationRequestDialog
        open={verifyDialogOpen}
        onOpenChange={setVerifyDialogOpen}
        presetListing={verifyPreset}
      />

      {/* ---- Filter Sheet ---- */}
      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent className="w-[85vw] max-w-sm">
          <SheetHeader>
            <SheetTitle className="text-left">Filters</SheetTitle>
            <SheetDescription className="text-left sr-only">Filter directory listings</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-6 overflow-y-auto max-h-[70vh] pb-6">
            {/* Category */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Category</h4>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setLocalCategory('')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
                    localCategory === '' ? 'bg-brand-teal text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  All
                </button>
                {(facets?.categories || []).map((c) => (
                  <button
                    key={c}
                    onClick={() => setLocalCategory(localCategory === c ? '' : c)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
                      localCategory === c ? 'bg-brand-teal text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Min rating */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Minimum rating</h4>
              <div className="flex flex-wrap gap-2">
                {RATING_OPTIONS.map((r) => (
                  <button
                    key={r.value}
                    onClick={() => setLocalMinRating(r.value)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all inline-flex items-center gap-1 ${
                      localMinRating === r.value ? 'bg-brand-teal text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {r.value > 0 && <Star className="size-3 fill-current" />} {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sort */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Sort by</h4>
              <div className="grid grid-cols-2 gap-2">
                {SORT_OPTIONS.map((s) => (
                  <label
                    key={s.value}
                    className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 cursor-pointer"
                  >
                    <Checkbox
                      checked={localSortBy === s.value}
                      onCheckedChange={() => setLocalSortBy(s.value)}
                      className="size-4"
                    />
                    <span className="text-xs text-foreground">{s.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-background border-t border-border/50 flex gap-2">
            <Button variant="outline" className="flex-1 h-10 rounded-xl text-xs" onClick={resetFilters}>
              Reset
            </Button>
            <Button className="flex-1 h-10 rounded-xl text-xs bg-brand-teal hover:bg-brand-deep text-white" onClick={applyFilters}>
              Apply Filters
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
