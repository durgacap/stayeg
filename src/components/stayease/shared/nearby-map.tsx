'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  TrainFront, Hospital, UtensilsCrossed, ShoppingBag, TreePine,
  Dumbbell, Landmark, Pill, MapPin, Navigation, Star, Phone, ExternalLink,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import GoogleMap from './google-map';
import { getNearbyPlaces, type NearbyPlace } from '@/lib/map-utils';
import { useAppStore } from '@/store/use-app-store';

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bangalore: { lat: 12.9716, lng: 77.5946 },
  Delhi: { lat: 28.6139, lng: 77.2090 },
  Mumbai: { lat: 19.0760, lng: 72.8777 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Hyderabad: { lat: 17.3850, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
};

const PLACE_CATEGORIES = [
  { id: 'all', label: 'All', icon: 'MapPin' },
  { id: 'Hospital', label: 'Hospitals', icon: 'Hospital' },
  { id: 'Mall', label: 'Malls', icon: 'ShoppingBag' },
  { id: 'Park', label: 'Parks', icon: 'TreePine' },
  { id: 'Metro Station', label: 'Metro', icon: 'TrainFront' },
  { id: 'Restaurant', label: 'Food', icon: 'UtensilsCrossed' },
  { id: 'ATM', label: 'ATMs', icon: 'Landmark' },
];

const ICON_MAP: Record<string, React.ElementType> = {
  TrainFront, Hospital, UtensilsCrossed, ShoppingBag, TreePine, Dumbbell, Landmark, Pill,
};

const CATEGORY_COLORS: Record<string, { bg: string; text: string; iconBg: string }> = {
  hospital: { bg: 'bg-red-50 dark:bg-red-900/20', text: 'text-red-600 dark:text-red-400', iconBg: 'bg-red-100 dark:bg-red-900/30' },
  mall: { bg: 'bg-purple-50 dark:bg-purple-900/20', text: 'text-purple-600 dark:text-purple-400', iconBg: 'bg-purple-100 dark:bg-purple-900/30' },
  park: { bg: 'bg-green-50 dark:bg-green-900/20', text: 'text-green-600 dark:text-green-400', iconBg: 'bg-green-100 dark:bg-green-900/30' },
  metro: { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-100 dark:bg-blue-900/30' },
  restaurant: { bg: 'bg-brand-teal/10', text: 'text-brand-teal', iconBg: 'bg-brand-teal/15' },
  atm: { bg: 'bg-teal-50 dark:bg-teal-900/20', text: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-100 dark:bg-teal-900/30' },
  gym: { bg: 'bg-brand-sage/10', text: 'text-brand-sage', iconBg: 'bg-brand-sage/15' },
  pharmacy: { bg: 'bg-pink-50 dark:bg-pink-900/20', text: 'text-pink-600 dark:text-pink-400', iconBg: 'bg-pink-100 dark:bg-pink-900/30' },
};

export default function NearbyMap() {
  const { selectedPG } = useAppStore();
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const city = selectedPG?.city || 'Bangalore';
  const coords = CITY_COORDS[city] || CITY_COORDS['Bangalore'];

  // Use PG's own coords if available
  const pgLat = selectedPG?.lat || coords.lat;
  const pgLng = selectedPG?.lng || coords.lng;

  const allPlaces = useMemo(() => getNearbyPlaces(city), [city]);

  const filteredPlaces = useMemo(() => {
    let places = activeCategory === 'all'
      ? allPlaces
      : allPlaces.filter(p => p.type === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      places = places.filter(
        (p) => p.name.toLowerCase().includes(q) || p.type.toLowerCase().includes(q)
      );
    }
    return places;
  }, [allPlaces, activeCategory, searchQuery, city]);

  return (
    <div className="space-y-6">
      {/* Map Section */}
      <Card className="border-0 shadow-sm rounded-xl overflow-hidden">
        <CardContent className="p-0">
          <GoogleMap
            lat={pgLat}
            lng={pgLng}
            zoom={15}
            height="300px"
          />
        </CardContent>
      </Card>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2">
        {PLACE_CATEGORIES.map((cat) => {
          const colors = CATEGORY_COLORS[cat.id] || { bg: 'bg-muted', text: 'text-muted-foreground', iconBg: 'bg-muted' };
          const Icon = cat.id === 'all' ? MapPin : (ICON_MAP[cat.icon] || MapPin);
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                isActive
                  ? `${colors.bg} ${colors.text} ring-1 ring-current/20`
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              <Icon className="size-3.5" />
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Search nearby places..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 border-gold/20 focus-visible:ring-gold rounded-xl h-10"
        />
      </div>

      {/* Places List */}
      <Card className="border-0 shadow-sm rounded-xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Navigation className="size-5 text-brand-teal" />
            Nearby Places
            <Badge variant="secondary" className="ml-auto text-xs font-normal">
              {filteredPlaces.length} found
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredPlaces.length === 0 ? (
            <div className="text-center py-8">
              <MapPin className="size-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No places found</p>
            </div>
          ) : (
            <div className="space-y-1 max-h-[480px] overflow-y-auto">
              {filteredPlaces.map((place, i) => (
                <PlaceItem key={place.name} place={place} index={i} pgLat={pgLat} pgLng={pgLng} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PlaceItem({ place, index, pgLat, pgLng }: { place: NearbyPlace; index: number; pgLat: number; pgLng: number }) {
  const colors = CATEGORY_COLORS[place.type.toLowerCase()] || { bg: 'bg-muted', text: 'text-muted-foreground', iconBg: 'bg-muted' };
  const Icon = ICON_MAP[PLACE_CATEGORIES.find((c) => c.id === place.type)?.icon || 'MapPin'] || MapPin;
  const directionsUrl = `https://www.openstreetmap.org/directions?from=${pgLat},${pgLng}&to=${place.lat},${place.lng}`;

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted transition-colors group"
    >
      <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${colors.iconBg}`}>
        <Icon className={`size-5 ${colors.text}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-foreground truncate">{place.name}</div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
          <span>{place.type}</span>
          <span>·</span>
          <span className="flex items-center gap-0.5">
            <MapPin className="size-3" /> {place.distance}
          </span>
          <span>·</span>
          <span className="flex items-center gap-0.5 text-brand-sage">
            <Star className="size-3 fill-brand-sage text-brand-sage" /> {place.rating}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {place.phone && (
          <a
            href={`tel:${place.phone}`}
            className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-brand-teal hover:bg-brand-teal/10 transition-colors"
            aria-label={`Call ${place.name}`}
          >
            <Phone className="size-3.5" />
          </a>
        )}
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-brand-teal hover:bg-brand-teal/10 transition-colors"
          aria-label={`Get directions to ${place.name}`}
        >
          <ExternalLink className="size-3.5" />
        </a>
      </div>
    </motion.div>
  );
}
