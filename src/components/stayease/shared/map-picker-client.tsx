'use client';

import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  ZoomControl,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Search, Crosshair, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ─── Custom Pin Icon ─────────────────────────────────────────────

const PIN_COLOR = '#2563EB';

function createPinIcon(color = PIN_COLOR) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="48" viewBox="0 0 36 48">
      <defs>
        <filter id="pin-shadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.3"/>
        </filter>
      </defs>
      <path d="M18 48 L3.06 16.8 Q0 10.8 0 7.2 Q0 0 18 0 Q36 0 36 7.2 Q36 10.8 32.94 16.8 Z"
        fill="${color}" stroke="white" stroke-width="2" filter="url(#pin-shadow)"/>
      <circle cx="18" cy="14" r="7" fill="white"/>
      <circle cx="18" cy="14" r="4" fill="${color}"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [36, 48],
    iconAnchor: [18, 48],
    popupAnchor: [0, -48],
  });
}

function createPulseIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="6" fill="#2563EB" opacity="0.3">
        <animate attributeName="r" values="6;10;6" dur="2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.3;0.1;0.3" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="10" cy="10" r="4" fill="#2563EB"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

// ─── City default coordinates ───────────────────────────────────

const CITY_COORDS: Record<string, [number, number]> = {
  Bangalore: [12.9716, 77.5946],
  Delhi: [28.6139, 77.2090],
  Mumbai: [19.0760, 72.8777],
  Pune: [18.5204, 73.8567],
  Hyderabad: [17.3850, 78.4867],
  Chennai: [13.0827, 80.2707],
  Kolkata: [22.5726, 88.3639],
  Jaipur: [26.9124, 75.7873],
};

// ─── Click handler component ────────────────────────────────────

function ClickHandler({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// ─── Map center updater ─────────────────────────────────────────

function MapCenterUpdater({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const prevRef = useRef({ lat, lng });

  useEffect(() => {
    if (prevRef.current.lat !== lat || prevRef.current.lng !== lng) {
      map.setView([lat, lng], map.getZoom(), { animate: true });
      prevRef.current = { lat, lng };
    }
  }, [lat, lng, map]);

  return null;
}

// ─── Props ──────────────────────────────────────────────────────

export interface MapPickerProps {
  city?: string;
  value?: { lat: number; lng: number } | null;
  onChange: (coords: { lat: number; lng: number } | null) => void;
  height?: string;
}

// ─── Main Component ─────────────────────────────────────────────

export default function MapPicker({
  city = 'Bangalore',
  value = null,
  onChange,
  height = '280px',
}: MapPickerProps) {
  const [mapReady, setMapReady] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [reverseAddress, setReverseAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const pinIcon = useMemo(() => createPinIcon(PIN_COLOR), []);
  const pulseIcon = useMemo(() => createPulseIcon(), []);

  const defaultCenter: [number, number] = useMemo(
    () => CITY_COORDS[city] || CITY_COORDS['Bangalore'],
    [city]
  );

  const mapCenter: [number, number] = useMemo(
    () => (value?.lat && value?.lng ? [value.lat, value.lng] : defaultCenter),
    [value, defaultCenter]
  );

  useEffect(() => {
    const timer = setTimeout(() => setMapReady(true), 50);
    return () => clearTimeout(timer);
  }, []);

  // Close search results on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      onChange({ lat, lng });
      setShowResults(false);

      // Reverse geocode to show address
      try {
        const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
        if (res.ok) {
          const json = await res.json();
          if (json?.data?.display_name) {
            setReverseAddress(json.data.display_name);
          }
        }
      } catch {
        // Ignore reverse geocode errors
      }
    },
    [onChange]
  );

  const handleSearch = useCallback(
    async (query: string) => {
      if (!query.trim()) {
        setSearchResults([]);
        setShowResults(false);
        return;
      }

      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const json = await res.json();
          setSearchResults(json?.data || []);
          setShowResults(true);
        }
      } catch {
        // Ignore errors
      } finally {
        setSearching(false);
      }
    },
    []
  );

  const handleSearchInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => handleSearch(val), 500);
  };

  const selectSearchResult = (result: any) => {
    onChange({ lat: result.lat, lng: result.lng });
    setSearchQuery(result.display_name.split(',').slice(0, 2).join(','));
    setReverseAddress(result.display_name);
    setShowResults(false);
  };

  const handleLocateMe = async () => {
    if (!navigator.geolocation) return;

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleClear = () => {
    onChange(null);
    setSearchQuery('');
    setReverseAddress('');
    setSearchResults([]);
    setShowResults(false);
  };

  if (!mapReady) {
    return (
      <div className="rounded-xl overflow-hidden border border-border bg-muted flex items-center justify-center" style={{ height }}>
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <div className="size-8 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
          <span className="text-xs">Loading map...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Search Bar */}
      <div ref={searchRef} className="relative">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search for a location..."
              value={searchQuery}
              onChange={handleSearchInput}
              onFocus={() => searchResults.length > 0 && setShowResults(true)}
              className="pl-9 pr-9 h-10 rounded-xl border-border text-sm"
            />
            {searching && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground animate-spin" />
            )}
            {!searching && searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setSearchResults([]); setShowResults(false); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="shrink-0 size-10 rounded-xl"
            onClick={handleLocateMe}
            disabled={locating}
            title="Use my current location"
          >
            <Crosshair className={`size-4 ${locating ? 'animate-pulse' : ''}`} />
          </Button>
        </div>

        {/* Search Results Dropdown */}
        {showResults && searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-[1100] mt-1 bg-popover border border-border rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
            {searchResults.map((result: any, idx: number) => (
              <button
                key={idx}
                onClick={() => selectSearchResult(result)}
                className="w-full px-3 py-2.5 text-left hover:bg-muted transition-colors border-b border-border/50 last:border-0"
              >
                <div className="text-sm font-medium text-foreground truncate">
                  {result.display_name.split(',')[0]}
                </div>
                <div className="text-xs text-muted-foreground truncate mt-0.5">
                  {result.display_name.split(',').slice(1, 3).join(',')}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map */}
      <div className="relative rounded-xl overflow-hidden border border-border" style={{ height }}>
        <MapContainer
          center={mapCenter}
          zoom={value ? 16 : 13}
          scrollWheelZoom={true}
          zoomControl={false}
          className="w-full h-full"
          style={{ minHeight: height }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ZoomControl position="bottomright" />
          <MapCenterUpdater lat={mapCenter[0]} lng={mapCenter[1]} />
          <ClickHandler onMapClick={handleMapClick} />

          {value?.lat && value?.lng && (
            <Marker position={[value.lat, value.lng]} icon={pinIcon}>
              <Popup>
                <div className="text-sm font-semibold min-w-[160px]">Your PG Location</div>
                {reverseAddress && (
                  <div className="text-xs text-gray-500 mt-1">{reverseAddress.split(',').slice(0, 2).join(',')}</div>
                )}
              </Popup>
            </Marker>
          )}
        </MapContainer>

        {/* Overlay hint when no pin */}
        {!value && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="bg-background/90 backdrop-blur-sm px-4 py-2.5 rounded-xl shadow-lg border border-border flex items-center gap-2">
              <MapPin className="size-4 text-brand-teal" />
              <span className="text-sm font-medium text-foreground">Click on the map or search to pin location</span>
            </div>
          </div>
        )}
      </div>

      {/* Coordinates display */}
      {value?.lat && value?.lng && (
        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            <span className="font-mono">{value.lat.toFixed(6)}, {value.lng.toFixed(6)}</span>
            {reverseAddress && (
              <span className="ml-2 text-foreground/70 truncate max-w-[250px] inline-block align-bottom">
                {reverseAddress.split(',').slice(0, 3).join(',')}
              </span>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={handleClear} className="h-7 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg gap-1">
            <X className="size-3" /> Clear Pin
          </Button>
        </div>
      )}
    </div>
  );
}
