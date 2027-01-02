'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  TrainFront,
  Hospital,
  UtensilsCrossed,
  ShoppingBag,
  TreePine,
  Dumbbell,
  Landmark,
  Pill,
  MapPin,
  Navigation,
  Building2,
  ExternalLink,
  Search,
  ShoppingCart,
  Compass,
  Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api-client';
import { useAppStore } from '@/store/use-app-store';
import type { PG } from '@/lib/types';

interface NearbyCategory {
  name: string;
  query: string;
  hint: string;
  icon: React.ElementType;
  bg: string;
  text: string;
  iconBg: string;
}

interface RealPlace {
  name: string;
  type: string;
  address?: string;
  distance?: string;
  lat?: number;
  lng?: number;
}

const SURROUNDING_CATEGORIES: NearbyCategory[] = [
  { name: 'Shopping Malls', query: 'shopping mall', hint: 'Malls & retail', icon: ShoppingBag, bg: 'bg-brand-teal/5', text: 'text-brand-teal', iconBg: 'bg-brand-teal/15' },
  { name: 'Famous Places', query: 'tourist attraction landmark', hint: 'Spots to visit', icon: Compass, bg: 'bg-amber-50/70', text: 'text-amber-700', iconBg: 'bg-amber-100' },
  { name: 'Metro Stations', query: 'metro station', hint: 'Daily commute', icon: TrainFront, bg: 'bg-sky-50/70', text: 'text-sky-700', iconBg: 'bg-sky-100' },
  { name: 'Groceries & Daily', query: 'supermarket grocery store', hint: 'Daily essentials', icon: ShoppingCart, bg: 'bg-emerald-50/70', text: 'text-emerald-700', iconBg: 'bg-emerald-100' },
  { name: 'Hospitals', query: 'hospital clinic', hint: 'Medical care', icon: Hospital, bg: 'bg-rose-50/70', text: 'text-rose-700', iconBg: 'bg-rose-100' },
  { name: 'Pharmacies', query: 'pharmacy medical store', hint: '24/7 medicines', icon: Pill, bg: 'bg-purple-50/70', text: 'text-purple-700', iconBg: 'bg-purple-100' },
  { name: 'Banks & ATMs', query: 'bank atm', hint: 'Cash & banking', icon: Landmark, bg: 'bg-slate-50', text: 'text-slate-700', iconBg: 'bg-slate-200/70' },
  { name: 'Food & Cafes', query: 'restaurants cafes', hint: 'Eat out nearby', icon: UtensilsCrossed, bg: 'bg-orange-50/70', text: 'text-orange-700', iconBg: 'bg-orange-100' },
  { name: 'Parks & Lakes', query: 'park lake', hint: 'Walk & relax', icon: TreePine, bg: 'bg-lime-50/70', text: 'text-lime-700', iconBg: 'bg-lime-100' },
  { name: 'Gyms & Fitness', query: 'gym fitness center', hint: 'Stay fit', icon: Dumbbell, bg: 'bg-brand-sage/10', text: 'text-brand-sage', iconBg: 'bg-brand-sage/20' },
];

function parseAmenities(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
}

function GoogleMapEmbed({ pg, locationLabel }: { pg: PG | null; locationLabel: string }) {
  const searchQuery = encodeURIComponent(locationLabel);
  const src = `https://maps.google.com/maps?q=${searchQuery}&t=&z=14&ie=UTF8&iwloc=&output=embed`;

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-brand-lime/20 min-h-[340px] sm:min-h-[400px] bg-muted">
      <iframe
        src={src}
        width="100%"
        height="400"
        style={{ border: 0 }}
        allowFullScreen
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="w-full h-[340px] sm:h-[400px]"
        title={`Map around ${locationLabel}`}
      />
      <div className="absolute top-3 left-3 bg-card/95 backdrop-blur-sm rounded-xl px-3 py-2 shadow-sm flex items-center gap-2 max-w-[82%] border border-border/50">
        <div className="size-8 rounded-full bg-brand-teal flex items-center justify-center shrink-0">
          <MapPin className="size-4 text-white" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground truncate">
            {pg ? pg.name : 'Explore Bangalore'}
          </div>
          <div className="text-[11px] text-muted-foreground truncate">
            {pg ? (pg.address || pg.city || 'Bangalore') : 'Showing popular PG hubs — book a stay for exact surroundings'}
          </div>
        </div>
      </div>
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${searchQuery}`}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-3 right-3 bg-card/95 backdrop-blur-sm rounded-xl px-3 py-2 shadow-sm flex items-center gap-2 text-xs sm:text-sm font-medium text-foreground hover:bg-card transition-colors border border-border/50"
      >
        <Navigation className="size-4 text-brand-teal" />
        Open in Google Maps
      </a>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-muted/50">
      <div className="bg-background border-b">
        <div className="max-w-5xl mx-auto px-4 py-6">
          <div className="flex items-center gap-3">
            <div className="size-10 bg-muted rounded-xl animate-pulse" />
            <div>
              <div className="h-6 w-44 bg-muted rounded animate-pulse" />
              <div className="h-4 w-64 bg-muted rounded animate-pulse mt-1" />
            </div>
          </div>
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <div className="w-full h-[360px] bg-muted rounded-2xl animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function NearbyServices() {
  const { currentUser, selectedPG, setCurrentView } = useAppStore();
  const [activePG, setActivePG] = useState<PG | null>(null);
  const [loading, setLoading] = useState(true);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [livePlaces, setLivePlaces] = useState<RealPlace[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function fetchActivePG() {
      setLoading(true);
      if (selectedPG) {
        if (!cancelled) {
          setActivePG(selectedPG);
          setLoading(false);
        }
        return;
      }

      if (!currentUser?.id) {
        if (!cancelled) {
          setActivePG(null);
          setLoading(false);
        }
        return;
      }

      try {
        const bookingsRes = await authFetch(`/api/bookings?userId=${currentUser.id}`);
        const bookings = bookingsRes.ok ? await bookingsRes.json() : [];
        const list = Array.isArray(bookings) ? bookings : [];
        const activeBooking =
          list.find((b: { status?: string }) => b.status === 'ACTIVE') ||
          list.find((b: { status?: string }) => b.status === 'CONFIRMED') ||
          list.find((b: { status?: string }) => b.status === 'PENDING') ||
          null;

        const pgId = activeBooking?.pg_id || activeBooking?.pgId;
        if (pgId) {
          const pgRes = await authFetch(`/api/pgs/${pgId}`);
          const pg = pgRes.ok ? await pgRes.json() : null;
          if (!cancelled) setActivePG(pg || activeBooking?.pg || null);
        } else if (!cancelled) {
          setActivePG(null);
        }
      } catch {
        if (!cancelled) setActivePG(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchActivePG();
    return () => { cancelled = true; };
  }, [currentUser?.id, selectedPG]);

  // Fetch real surrounding places from OpenStreetMap Nominatim when coords exist
  useEffect(() => {
    const lat = Number((activePG as unknown as { latitude?: number; lat?: number } | null)?.latitude ?? (activePG as unknown as { lat?: number } | null)?.lat ?? 0);
    const lng = Number((activePG as unknown as { longitude?: number; lng?: number } | null)?.longitude ?? (activePG as unknown as { lng?: number } | null)?.lng ?? 0);
    if (!lat || !lng) return;

    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setPlacesLoading(true);
      try {
        const r = await fetch(`/api/places?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}&radius=2500`);
        const d = r.ok ? await r.json() : null;
        if (!cancelled) {
          setLivePlaces(Array.isArray(d?.data?.places) ? d.data.places.slice(0, 12) : []);
        }
      } catch {
        if (!cancelled) setLivePlaces([]);
      } finally {
        if (!cancelled) setPlacesLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [activePG]);

  const locationLabel = useMemo(() => {
    if (activePG?.address) return `${activePG.address}, ${activePG.city || 'Bangalore'}`;
    if (activePG?.name) return `${activePG.name}, ${activePG.city || 'Bangalore'}`;
    return 'Koramangala, Bangalore';
  }, [activePG]);

  const amenities = useMemo(() => parseAmenities(activePG?.amenities), [activePG?.amenities]);

  if (loading) return <LoadingState />;

  const mapsSearchUrl = (query: string) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query} near ${locationLabel}`)}`;

  return (
    <div className="min-h-screen bg-muted/50 pb-24">
      {/* Header */}
      <div className="bg-background border-b">
        <div className="max-w-5xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 bg-brand-teal/15 rounded-xl flex items-center justify-center shrink-0">
              <MapPin className="size-5 text-brand-teal" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-foreground">Surrounding Places</h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Malls, famous places, metro &amp; daily essentials near {activePG ? activePG.name : 'Bangalore PG hubs'}
              </p>
            </div>
          </div>
          {!activePG && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCurrentView('TENANT_EXPLORE')}>
              <Search className="size-3.5" /> Explore 2,400+ PGs
            </Button>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {!activePG && (
          <div className="rounded-2xl border border-brand-teal/20 bg-brand-teal/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Building2 className="size-5 text-brand-teal shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">Exploring Bangalore surroundings</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Book a PG (₹0 free) or pick a listing to see malls, metro, hospitals and daily needs right around your exact address.
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => setCurrentView('TENANT_EXPLORE')} className="shrink-0 bg-brand-teal hover:bg-brand-deep text-white">
              Find Your PG
            </Button>
          </div>
        )}

        {/* Map Area (keyless Google Maps embed) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <GoogleMapEmbed pg={activePG} locationLabel={locationLabel} />
        </motion.div>

        {/* Surrounding Categories Grid — honest one-tap Google Maps searches */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base sm:text-lg font-semibold text-foreground flex items-center gap-2">
              <Navigation className="size-4 sm:size-5 text-brand-teal" />
              Explore Essentials &amp; Places Around You
            </h2>
            <span className="text-[11px] text-muted-foreground hidden sm:inline">Opens live results in Google Maps</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {SURROUNDING_CATEGORIES.map((service, index) => {
              const Icon = service.icon;
              return (
                <motion.a
                  key={service.name}
                  href={mapsSearchUrl(service.query)}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.04 }}
                  whileHover={{ y: -2 }}
                  className="group block"
                >
                  <Card className={`border border-border/50 shadow-sm hover:shadow-md hover:border-brand-teal/40 transition-all h-full ${service.bg}`}>
                    <CardContent className="p-3.5 flex flex-col gap-2">
                      <div className="flex items-start justify-between">
                        <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${service.iconBg}`}>
                          <Icon className={`size-5 ${service.text}`} />
                        </div>
                        <ExternalLink className="size-3.5 text-muted-foreground opacity-60 group-hover:opacity-100 group-hover:text-brand-teal transition-colors" />
                      </div>
                      <div>
                        <div className="font-semibold text-xs sm:text-sm text-foreground leading-snug">{service.name}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">{service.hint}</div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.a>
              );
            })}
          </div>
        </div>

        {/* Live OpenStreetMap Places (only when PG coordinates are available) */}
        {(placesLoading || livePlaces.length > 0) && (
          <Card className="border-border/50 shadow-sm">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-sm sm:text-base text-foreground">Mapped Nearby Places</h3>
                <Badge variant="secondary" className="text-[10px]">Live OpenStreetMap</Badge>
              </div>
              {placesLoading ? (
                <div className="flex items-center gap-2 py-6 justify-center text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-brand-teal" />
                  Finding real places near your PG...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {livePlaces.map((place, i) => (
                    <a
                      key={`${place.name}-${i}`}
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        place.lat && place.lng ? `${place.lat},${place.lng}` : `${place.name} ${locationLabel}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 rounded-xl border border-border/50 hover:bg-muted/60 hover:border-brand-teal/30 transition-colors"
                    >
                      <div className="size-9 rounded-lg bg-brand-teal/10 text-brand-teal flex items-center justify-center shrink-0">
                        <MapPin className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-foreground truncate">{place.name}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {place.type}{place.address ? ` · ${place.address}` : ''}
                        </p>
                      </div>
                      {place.distance && (
                        <span className="text-xs font-semibold text-brand-teal shrink-0">{place.distance}</span>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* PG Amenities snapshot when active */}
        {amenities.length > 0 && (
          <Card className="border-border/50 shadow-sm">
            <CardContent className="p-4 sm:p-5">
              <h3 className="font-semibold text-sm text-foreground mb-2.5">Included at {activePG?.name}</h3>
              <div className="flex flex-wrap gap-2">
                {amenities.map((item) => (
                  <Badge key={item} variant="secondary" className="text-xs font-medium bg-brand-teal/10 text-brand-teal border-0">
                    {item}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
