'use client';

/**
 * TenantExplore — Explore 2400+ real PG listings across Bangalore (StayEg
 * directory). Professional card grid with photos, ratings, prices, filters,
 * facets, pagination and interest actions. OYO/Zolo-style experience.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, SlidersHorizontal, MapPin, ChevronLeft, ChevronRight, Building2, Compass, Phone, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';
import { authFetch, isDemoMode } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import DirectoryCard, { type DirectoryListingLite } from './directory-card';

interface ApiListing extends DirectoryListingLite {
  category: string;
}

interface Facets { areas: string[]; categories: string[]; total: number }

const PAGE_SIZE = 12;

export default function TenantExplore() {
  const { setCurrentView, setSelectedDirectoryId, isLoggedIn, currentUser, goBack, exploreState, setExploreState } = useAppStore();

  const [listings, setListings] = useState<ApiListing[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters are seeded from the persisted store so back-navigation and
  // refresh restore the user's exact search (task: "back button not working")
  const [query, setQuery] = useState(exploreState.query);
  const [debouncedQ, setDebouncedQ] = useState(exploreState.query);
  const [area, setArea] = useState(exploreState.area);
  const [category, setCategory] = useState(exploreState.category);
  const [gender, setGender] = useState<'ALL' | 'MALE' | 'FEMALE' | 'UNISEX'>(exploreState.gender);
  const [maxPrice, setMaxPrice] = useState(exploreState.maxPrice);
  const [verifiedOnly, setVerifiedOnly] = useState(exploreState.verifiedOnly);
  const [minRating, setMinRating] = useState(exploreState.minRating);
  const [sortBy, setSortBy] = useState(exploreState.sortBy);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  // Persist filters back to the store (debounced query handled separately)
  useEffect(() => { setExploreState({ query }); }, [query, setExploreState]);
  useEffect(() => { setExploreState({ area }); }, [area, setExploreState]);
  useEffect(() => { setExploreState({ category }); }, [category, setExploreState]);
  useEffect(() => { setExploreState({ gender }); }, [gender, setExploreState]);
  useEffect(() => { setExploreState({ maxPrice }); }, [maxPrice, setExploreState]);
  useEffect(() => { setExploreState({ verifiedOnly }); }, [verifiedOnly, setExploreState]);
  useEffect(() => { setExploreState({ minRating }); }, [minRating, setExploreState]);
  useEffect(() => { setExploreState({ sortBy }); }, [sortBy, setExploreState]);

  const [interestedListing, setInterestedListing] = useState<ApiListing | null>(null);
  const [interestName, setInterestName] = useState('');
  const [interestPhone, setInterestPhone] = useState('');
  const [interestSubmitting, setInterestSubmitting] = useState(false);
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(query), 400);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => { if (currentUser) { setInterestName(currentUser.name || ''); setInterestPhone(currentUser.phone || ''); } }, [currentUser]);

  // Load my interests (for heart state)
  useEffect(() => {
    if (!isLoggedIn || isDemoMode()) return;
    authFetch('/api/pg-directory/interest')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.interests) setMyInterests(new Set(d.interests.map((i: { directoryId: string }) => i.directoryId))); })
      .catch(() => null);
  }, [isLoggedIn]);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        sortBy,
      });
      if (debouncedQ) sp.set('q', debouncedQ);
      if (area) sp.set('area', area);
      if (category) sp.set('category', category);
      if (minRating > 0) sp.set('minRating', String(minRating));
      if (verifiedOnly) sp.set('verifiedOnly', 'true');
      // MALE/FEMALE are filtered SERVER-SIDE (pagination-correct totals).
      // UNISEX needs "NOT female AND NOT male" which PostgREST or() cannot
      // express — that one stays client-side and is topped up below.
      if (gender === 'MALE' || gender === 'FEMALE') sp.set('gender', gender);
      if (page === 1) sp.set('facets', 'true');

      const fetchServerPage = async (p: number) => {
        const qp = new URLSearchParams(sp);
        qp.set('page', String(p));
        qp.delete('facets');
        const res = await fetch(`/api/pg-directory?${qp.toString()}`);
        if (!res.ok) throw new Error('Failed to load PGs');
        return (await res.json()) as { listings: ApiListing[]; total: number; pages: number; facets?: Facets };
      };

      // Exact client-side re-filter (trims MALE over-fetch, applies the
      // derived Co-living + max-price filters that the API cannot do)
      const matches = (l: ApiListing) => {
        if (gender !== 'ALL' && l.genderPolicy !== gender) return false;
        if (maxPrice < 20000 && (l.priceFrom || 0) > maxPrice) return false;
        return true;
      };

      const first = await fetchServerPage(page);
      let rows = (first.listings || []).filter(matches);

      // Top-up loop: derived-field filters (Co-living / max price) shrink
      // each server page AFTER pagination, which previously made matching
      // PGs "not load" on sparse pages. Fetch up to 2 extra server pages so
      // the user sees a full page of matching PGs.
      const needsTopUp = gender === 'UNISEX' || maxPrice < 20000;
      if (needsTopUp && rows.length < PAGE_SIZE) {
        for (let extra = 1; extra <= 2; extra++) {
          const nextServerPage = page + extra;
          if (nextServerPage > (first.pages || 1)) break;
          const more = await fetchServerPage(nextServerPage);
          rows = rows.concat(((more.listings || []) as ApiListing[]).filter(matches));
          if (rows.length >= PAGE_SIZE) break;
        }
      }

      setListings(rows.slice(0, PAGE_SIZE));
      setTotal(first.total || 0);
      setPages(first.pages || 1);
      if (first.facets) setFacets(first.facets);
    } catch {
      toast.error('Could not load PG listings. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, debouncedQ, area, category, minRating, gender, maxPrice, verifiedOnly]);

  useEffect(() => { fetchListings(); }, [fetchListings]);
  // Reset page when filters change
  useEffect(() => { setPage(1); }, [debouncedQ, area, category, minRating, gender, maxPrice, verifiedOnly, sortBy]);

  const openDetail = useCallback((l: DirectoryListingLite) => {
    setSelectedDirectoryId(l.id);
    setCurrentView('PG_DIRECTORY_DETAIL');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }, [setCurrentView, setSelectedDirectoryId]);

  const openInterestDialog = useCallback((l: DirectoryListingLite) => {
    if (isDemoMode()) { toast.info('Sign in with a real account to show interest.'); setCurrentView('LOGIN'); return; }
    if (!isLoggedIn) { toast.info('Please login to show interest'); setCurrentView('LOGIN'); return; }
    setInterestedListing(l as ApiListing);
  }, [isLoggedIn, setCurrentView]);

  const submitInterest = async () => {
    if (!interestedListing) return;
    setInterestSubmitting(true);
    try {
      const res = await authFetch('/api/pg-directory/interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directoryId: interestedListing.id, type: 'INTEREST', name: interestName, phone: interestPhone }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed');
      toast.success('Interest recorded! StayEg will contact you after owner verification.');
      setMyInterests((prev) => new Set(prev).add(interestedListing.id));
      setInterestedListing(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to record interest');
    } finally {
      setInterestSubmitting(false);
    }
  };

  const activeFilters = (area ? 1 : 0) + (category ? 1 : 0) + (gender !== 'ALL' ? 1 : 0) + (maxPrice < 20000 ? 1 : 0) + (minRating > 0 ? 1 : 0) + (verifiedOnly ? 1 : 0);

  const stats = useMemo(() => {
    if (!facets) return null;
    return { total: facets.total, areas: facets.areas.length };
  }, [facets]);

  return (
    <div className="@container max-w-6xl mx-auto px-4 md:px-6 py-4 md:py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={goBack} aria-label="Go back" className="md:hidden"><ChevronLeft className="size-4" /></Button>
          <div>
            <h1 className="text-lg md:text-xl font-bold flex items-center gap-2"><Compass className="size-5 text-brand-teal" /> Explore PGs</h1>
            <p className="text-xs text-muted-foreground">{stats ? `${stats.total.toLocaleString('en-IN')} real PGs across ${stats.areas}+ Bangalore areas` : '2,400+ real PGs across Bangalore'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-[150px]" aria-label="Sort by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="rating">Top rated</SelectItem>
              <SelectItem value="reviews">Most reviewed</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="area">Area A–Z</SelectItem>
            </SelectContent>
          </Select>
          <Button variant={showFilters ? 'default' : 'outline'} size="sm" onClick={() => setShowFilters(!showFilters)} className="gap-1.5">
            <SlidersHorizontal className="size-4" /> Filters{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search PG name, area or address… e.g. Whitefield, BTM"
          className="pl-9 h-11 rounded-xl"
          aria-label="Search PGs"
        />
      </div>

      {/* Filter panel */}
      {showFilters && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
          <div className="rounded-2xl border border-border/60 bg-card p-4 grid gap-4 @xl:grid-cols-2 @5xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Area</Label>
              <Select value={area || 'all'} onValueChange={(v) => setArea(v === 'all' ? '' : v)}>
                <SelectTrigger aria-label="Area"><SelectValue placeholder="All areas" /></SelectTrigger>
                <SelectContent className="max-h-64">
                  <SelectItem value="all">All areas</SelectItem>
                  {facets?.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Property type</Label>
              <Select value={category || 'all'} onValueChange={(v) => setCategory(v === 'all' ? '' : v)}>
                <SelectTrigger aria-label="Property type"><SelectValue placeholder="All types" /></SelectTrigger>
                <SelectContent className="max-h-64">
                  <SelectItem value="all">All types</SelectItem>
                  {facets?.categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Suitable for</Label>
              <Select value={gender} onValueChange={(v) => setGender(v as typeof gender)}>
                <SelectTrigger aria-label="Suitable for"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Everyone</SelectItem>
                  <SelectItem value="FEMALE">Ladies only</SelectItem>
                  <SelectItem value="MALE">Gents only</SelectItem>
                  <SelectItem value="UNISEX">Co-living</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Min rating: {minRating > 0 ? `${minRating}+` : 'Any'}</Label>
              <div className="flex gap-1">
                {[0, 3, 3.5, 4, 4.5].map((r) => (
                  <button
                    key={r}
                    onClick={() => setMinRating(r)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${minRating === r ? 'border-brand-teal bg-brand-teal/10 text-brand-teal' : 'border-border/60 text-muted-foreground hover:border-brand-teal/50'}`}
                  >
                    {r === 0 ? 'Any' : `${r}+`}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Max budget: up to ₹{maxPrice.toLocaleString('en-IN')}/month</Label>
              <Slider value={[maxPrice]} onValueChange={(v) => setMaxPrice(v[0])} min={3000} max={20000} step={500} className="py-2" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border/60 px-3 py-2.5 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">Verified &amp; verification-requested only</p>
                <p className="text-[11px] text-muted-foreground">Show PGs whose owners have connected with StayEg</p>
              </div>
              <Switch checked={verifiedOnly} onCheckedChange={setVerifiedOnly} aria-label="Verified only" />
            </div>
            {activeFilters > 0 && (
              <div className="sm:col-span-2 lg:col-span-4">
                <Button variant="ghost" size="sm" onClick={() => { setArea(''); setCategory(''); setGender('ALL'); setMaxPrice(20000); setMinRating(0); setVerifiedOnly(false); }}>
                  Clear all filters
                </Button>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Area chips */}
      {!area && facets && facets.areas.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]" aria-label="Popular areas">
          {facets.areas.slice(0, 12).map((a) => (
            <button
              key={a}
              onClick={() => setArea(a)}
              className="shrink-0 rounded-full border border-border/60 bg-card px-3.5 py-1.5 text-xs font-medium hover:border-brand-teal hover:text-brand-teal transition-colors flex items-center gap-1"
            >
              <MapPin className="size-3" /> {a}
            </button>
          ))}
        </div>
      )}

      {/* Results */}
      <div aria-live="polite">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(PAGE_SIZE)].map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-44 rounded-2xl" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
            <Building2 className="mx-auto size-10 text-muted-foreground" />
            <p className="text-sm font-medium">No PGs match your filters</p>
            <p className="text-xs text-muted-foreground">Try widening your budget or choosing a different area.</p>
            <Button variant="outline" size="sm" onClick={() => { setQuery(''); setArea(''); setCategory(''); setGender('ALL'); setMaxPrice(20000); setMinRating(0); setVerifiedOnly(false); }}>
              Reset filters
            </Button>
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-3">
              Showing <span className="font-semibold text-foreground">{listings.length}</span> of {total.toLocaleString('en-IN')} listings · page {page} of {pages}
            </p>
            <div className="grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-4">
              {listings.map((l, i) => (
                <DirectoryCard
                  key={l.id}
                  listing={l}
                  index={i}
                  onOpen={openDetail}
                  onInterest={openInterestDialog}
                  isInterested={myInterests.has(l.id)}
                />
              ))}
            </div>
            {/* Pagination */}
            {pages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2">
                <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Previous page"><ChevronLeft className="size-4" /></Button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, pages) }, (_, idx) => {
                    let n = page;
                    if (page <= 3) n = idx + 1;
                    else if (page >= pages - 2) n = pages - 4 + idx;
                    else n = page - 2 + idx;
                    if (n < 1 || n > pages) return null;
                    return (
                      <button
                        key={n}
                        onClick={() => setPage(n)}
                        className={`size-9 rounded-lg text-xs font-semibold transition-colors ${n === page ? 'bg-brand-teal text-white' : 'border border-border/60 text-muted-foreground hover:border-brand-teal'}`}
                        aria-current={n === page ? 'page' : undefined}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
                <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} aria-label="Next page"><ChevronRight className="size-4" /></Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Unverified notice */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 text-amber-600 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-amber-900">PGs shown are not verified yet — costs are real-time market estimates</p>
          <p className="text-xs text-amber-800/90 mt-0.5">
            These listings come from StayEg&apos;s public directory of real Bangalore PGs. Prices are live StayEg market estimates
            for 2025–26 with 2026/2027 projections — confirm the real cost directly with the PG. Owners are being onboarded
            right now and owner-verified prices will start appearing soon. Interested tenants are contacted in order of request.
          </p>
          <div className="mt-2.5">
            <Button size="sm" variant="outline" className="h-8 gap-1.5 border-amber-300 text-amber-900 hover:bg-amber-100" onClick={() => setCurrentView('OWNER_CLAIM')}>
              <Building2 className="size-3.5" /> PG owner? Take control of your listing
            </Button>
          </div>
        </div>
      </div>

      {/* Contact operations */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-teal/30 bg-brand-teal/5 p-4">
        <div>
          <p className="text-sm font-semibold">Need help choosing?</p>
          <p className="text-xs text-muted-foreground">StayEg operations can suggest verified options in your budget.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setCurrentView('TENANT_SUPPORT')}>Chat support</Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCurrentView('POLLS')}>
            What&apos;s next? Vote
          </Button>
        </div>
      </div>

      {/* Interest dialog */}
      <Dialog open={!!interestedListing} onOpenChange={(open) => !open && setInterestedListing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Show interest</DialogTitle>
            <DialogDescription>
              {interestedListing?.name} · {interestedListing?.area}. We&apos;ll notify you when the owner completes verification.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-1.5"><Label htmlFor="ex-name">Your name</Label><Input id="ex-name" value={interestName} onChange={(e) => setInterestName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ex-phone">Phone</Label><Input id="ex-phone" value={interestPhone} onChange={(e) => setInterestPhone(e.target.value)} inputMode="tel" placeholder="10-digit mobile" /></div>
            <Button className="w-full" onClick={submitInterest} disabled={interestSubmitting}>{interestSubmitting ? 'Saving…' : 'Record my interest'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
