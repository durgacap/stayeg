'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, Star, MapPin, Building2, ShieldCheck, BedDouble,
  Wifi, Snowflake, UtensilsCrossed, Shirt, Car, Dumbbell,
  Camera, Zap, BookOpen, Sparkles, SlidersHorizontal, Mic,
  RotateCcw, FilterX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';
import { isDemoMode } from '@/lib/api-client';
import { getDemoPGs } from '@/lib/demo-data';
import { CITIES, AMENITIES_LIST } from '@/lib/constants';
import { staggerContainer, staggerItem, fadeIn } from '@/lib/animations';
import type { AppView, PGGender } from '@/lib/types';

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
  description?: string;
  security_deposit?: number;
  rooms?: any[];
}

// ---------------------------------------------------------------------------
// Amenity icon mapping
// ---------------------------------------------------------------------------
const AMENITY_ICON: Record<string, typeof Wifi> = {
  wifi: Wifi, ac: Snowflake, food: UtensilsCrossed, laundry: Shirt,
  parking: Car, gym: Dumbbell, cctv: Camera, power_backup: Zap,
  study_table: BookOpen, housekeeping: Sparkles,
};

// ---------------------------------------------------------------------------
// Gender chip config
// ---------------------------------------------------------------------------
const GENDER_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'UNISEX', label: 'Unisex' },
];

// ---------------------------------------------------------------------------
// PG Card
// ---------------------------------------------------------------------------
function PGCard({ pg, onSelect }: { pg: DemoPG; onSelect: () => void }) {
  const img = pg.images?.[0] || '';
  const availBeds = (pg.rooms || []).reduce((acc: number, r: any) => {
    return acc + (r.beds || []).filter((b: any) => b.status === 'AVAILABLE').length;
  }, 0);

  const genderColors: Record<string, string> = {
    MALE: 'bg-blue-100 text-blue-700',
    FEMALE: 'bg-pink-100 text-pink-700',
    UNISEX: 'bg-purple-100 text-purple-700',
  };

  const topAmenities = pg.amenities?.slice(0, 4) || [];

  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      className="cursor-pointer"
      onClick={onSelect}
    >
      <div className="overflow-hidden rounded-2xl bg-card border border-border/50 shadow-sm hover:shadow-lg transition-all">
        {/* Image */}
        <div className="relative h-40 bg-muted">
          {img && (
            <Image src={img} alt={pg.name} fill className="object-cover" sizes="(max-width: 640px) 100vw, 400px" />
          )}
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          {/* Badges */}
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            {pg.is_verified && (
              <Badge className="bg-brand-teal text-white text-[10px] px-1.5 py-0.5 border-0 gap-1">
                <ShieldCheck className="size-3" /> Verified
              </Badge>
            )}
            <Badge className={`${genderColors[pg.gender] || 'bg-gray-100 text-gray-700'} text-[10px] px-1.5 py-0.5 border-0`}>
              {pg.gender}
            </Badge>
          </div>
          {/* Price overlay */}
          <div className="absolute bottom-2.5 right-2.5 bg-white/95 backdrop-blur-sm rounded-lg px-2.5 py-1 shadow-sm">
            <div className="flex items-center gap-0.5 font-bold text-sm text-brand-teal">
              ₹{pg.price.toLocaleString('en-IN')}
            </div>
            <span className="text-[9px] text-muted-foreground">/month</span>
          </div>
        </div>

        {/* Content */}
        <div className="p-3.5 space-y-2">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold text-sm text-foreground leading-tight line-clamp-1">{pg.name}</h3>
              <div className="flex items-center gap-0.5 shrink-0">
                <Star className="size-3.5 text-amber-500 fill-amber-500" />
                <span className="text-xs font-bold text-foreground">{pg.rating}</span>
                <span className="text-[10px] text-muted-foreground">({pg.total_reviews})</span>
              </div>
            </div>
            <div className="flex items-center gap-1 mt-1">
              <MapPin className="size-3 text-muted-foreground shrink-0" />
              <span className="text-[11px] text-muted-foreground truncate">{pg.address}</span>
            </div>
          </div>

          {/* Amenity icons */}
          <div className="flex items-center gap-1.5">
            {topAmenities.map((a) => {
              const Icon = AMENITY_ICON[a];
              return Icon ? (
                <div key={a} className="size-6 rounded-md bg-muted/80 flex items-center justify-center">
                  <Icon className="size-3 text-muted-foreground" />
                </div>
              ) : null;
            })}
            {pg.amenities.length > 4 && (
              <span className="text-[10px] text-muted-foreground ml-0.5">+{pg.amenities.length - 4}</span>
            )}
          </div>

          {/* Available beds */}
          <div className="flex items-center gap-1.5">
            <BedDouble className="size-3.5 text-green-600" />
            <span className="text-xs text-green-700 font-medium">{availBeds} beds available</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export default function TenantExplore() {
  const { setCurrentView, setSelectedPG, searchFilters, setSearchFilters } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [pgs, setPGs] = useState<DemoPG[]>([]);
  const [searchQuery, setSearchQuery] = useState(searchFilters.query || '');
  const [filterOpen, setFilterOpen] = useState(false);
  const demo = isDemoMode();

  // Local filter state for sheet
  const [localGender, setLocalGender] = useState<string>(searchFilters.gender || 'ALL');
  const [localMinPrice, setLocalMinPrice] = useState(searchFilters.minPrice || 0);
  const [localMaxPrice, setLocalMaxPrice] = useState(searchFilters.maxPrice || 30000);
  const [localAmenities, setLocalAmenities] = useState<string[]>(searchFilters.amenities || []);

  // Load PGs
  useEffect(() => {
    const timer = setTimeout(() => {
      if (demo) {
        const data = getDemoPGs();
        setPGs(data as unknown as DemoPG[]);
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [demo]);

  // Filter PGs
  const filteredPGs = useMemo(() => {
    let result = [...pgs];
    const q = searchQuery.toLowerCase();
    if (q) {
      result = result.filter(
        (pg) => pg.name.toLowerCase().includes(q) || pg.address.toLowerCase().includes(q)
      );
    }
    const gender = searchFilters.gender;
    if (gender && gender !== 'ALL') {
      result = result.filter((pg) => pg.gender === gender);
    }
    if (searchFilters.minPrice > 0) {
      result = result.filter((pg) => pg.price >= searchFilters.minPrice);
    }
    if (searchFilters.maxPrice < 30000) {
      result = result.filter((pg) => pg.price <= searchFilters.maxPrice);
    }
    if (searchFilters.amenities.length > 0) {
      result = result.filter((pg) =>
        searchFilters.amenities.every((a) => pg.amenities.includes(a))
      );
    }
    return result;
  }, [pgs, searchQuery, searchFilters]);

  const handleSearch = useCallback(() => {
    setSearchFilters({ query: searchQuery });
  }, [searchQuery, setSearchFilters]);

  const applyFilters = useCallback(() => {
    setSearchFilters({
      gender: localGender as PGGender | 'ALL',
      minPrice: localMinPrice,
      maxPrice: localMaxPrice,
      amenities: localAmenities,
    });
    setFilterOpen(false);
  }, [localGender, localMinPrice, localMaxPrice, localAmenities, setSearchFilters]);

  const resetFilters = useCallback(() => {
    setLocalGender('ALL');
    setLocalMinPrice(0);
    setLocalMaxPrice(30000);
    setLocalAmenities([]);
    setSearchFilters({ gender: 'ALL', minPrice: 0, maxPrice: 30000, amenities: [] });
    setFilterOpen(false);
  }, [setSearchFilters]);

  const hasActiveFilters = searchFilters.gender !== 'ALL' || searchFilters.minPrice > 0 || searchFilters.maxPrice < 30000 || searchFilters.amenities.length > 0;

  // City chips
  const popularCities = ['Bangalore', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune'];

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
            <Skeleton className="h-40 w-full rounded-2xl" />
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
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search PGs by name or area..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setSearchFilters({ query: e.target.value }); }}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="pl-9 pr-4 h-10 rounded-xl border-border/60 bg-muted/30 focus:bg-background transition-colors text-sm"
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          className={`h-10 w-10 rounded-xl shrink-0 ${hasActiveFilters ? 'border-brand-teal bg-brand-teal/5 text-brand-teal' : ''}`}
          onClick={() => setFilterOpen(true)}
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      </motion.div>

      {/* ---- City Chips ---- */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-4 px-4 scrollbar-none">
        {popularCities.map((city) => (
          <button
            key={city}
            onClick={() => setSearchFilters({ city })}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
              searchFilters.city === city
                ? 'bg-brand-teal text-white shadow-sm'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted'
            }`}
          >
            {city}
          </button>
        ))}
      </div>

      {/* ---- Gender Filter Chips ---- */}
      <div className="flex items-center gap-2">
        {GENDER_OPTIONS.map((g) => (
          <button
            key={g.value}
            onClick={() => setSearchFilters({ gender: g.value as PGGender | 'ALL' })}
            className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all ${
              searchFilters.gender === g.value
                ? 'bg-brand-teal/10 text-brand-teal border border-brand-teal/30'
                : 'bg-transparent text-muted-foreground border border-transparent hover:bg-muted/50'
            }`}
          >
            {g.label}
          </button>
        ))}
        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3" /> Clear
          </button>
        )}
      </div>

      {/* ---- Results Header ---- */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-foreground">
          {filteredPGs.length} PG{filteredPGs.length !== 1 ? 's' : ''} found
        </h2>
      </div>

      {/* ---- PG Cards ---- */}
      <AnimatePresence mode="wait">
        {filteredPGs.length > 0 ? (
          <motion.div
            key="results"
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="space-y-3"
          >
            {filteredPGs.map((pg) => (
              <motion.div key={pg.id} variants={staggerItem}>
                <PGCard
                  pg={pg}
                  onSelect={() => {
                    setSelectedPG(pg as any);
                    setCurrentView('PG_DETAIL');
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
            <h3 className="font-semibold text-foreground">No PGs Found</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-[240px]">
              Try adjusting your filters or search to find more options
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 h-8 text-xs rounded-lg"
              onClick={resetFilters}
            >
              <RotateCcw className="size-3 mr-1" /> Reset Filters
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- Filter Sheet ---- */}
      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent className="w-[85vw] max-w-sm">
          <SheetHeader>
            <SheetTitle className="text-left">Filters</SheetTitle>
            <SheetDescription className="text-left sr-only">Filter PG listings</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-6 overflow-y-auto max-h-[70vh] pb-6">
            {/* Gender */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Gender</h4>
              <div className="flex flex-wrap gap-2">
                {GENDER_OPTIONS.map((g) => (
                  <button
                    key={g.value}
                    onClick={() => setLocalGender(g.value)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
                      localGender === g.value
                        ? 'bg-brand-teal text-white'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Range */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Price Range</h4>
              <div className="flex gap-2 items-center">
                <Input
                  type="number"
                  placeholder="Min"
                  value={localMinPrice || ''}
                  onChange={(e) => setLocalMinPrice(Number(e.target.value) || 0)}
                  className="h-9 text-xs rounded-lg"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="number"
                  placeholder="Max"
                  value={localMaxPrice === 30000 ? '' : localMaxPrice}
                  onChange={(e) => setLocalMaxPrice(Number(e.target.value) || 30000)}
                  className="h-9 text-xs rounded-lg"
                />
              </div>
              <div className="flex gap-1.5 mt-2">
                {[
                  { label: 'Under ₹8K', min: 0, max: 8000 },
                  { label: '₹8K-12K', min: 8000, max: 12000 },
                  { label: '₹12K-15K', min: 12000, max: 15000 },
                  { label: '₹15K+', min: 15000, max: 30000 },
                ].map((r) => (
                  <button
                    key={r.label}
                    onClick={() => { setLocalMinPrice(r.min); setLocalMaxPrice(r.max); }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-all ${
                      localMinPrice === r.min && localMaxPrice === r.max
                        ? 'bg-brand-teal/10 text-brand-teal border border-brand-teal/30'
                        : 'bg-muted/50 text-muted-foreground'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Amenities */}
            <div>
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2.5">Amenities</h4>
              <div className="grid grid-cols-2 gap-2">
                {AMENITIES_LIST.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 cursor-pointer">
                    <Checkbox
                      checked={localAmenities.includes(a.id)}
                      onCheckedChange={(checked) => {
                        setLocalAmenities(
                          checked
                            ? [...localAmenities, a.id]
                            : localAmenities.filter((x) => x !== a.id)
                        );
                      }}
                      className="size-4"
                    />
                    <span className="text-xs text-foreground">{a.label}</span>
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
