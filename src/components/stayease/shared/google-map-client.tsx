'use client';

import { useEffect, useRef, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// ─── Fix Leaflet default icon paths ───────────────────────────────
// In Next.js, the default marker icons break because the asset paths are wrong.
// We create custom inline SVG markers instead.

const BRANDING_COLOR = '#2563EB'; // brand-teal
const GOLD_COLOR = '#C9A84C';

function createBrandIcon(color: string = BRANDING_COLOR, size = 36) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 12}" viewBox="0 0 ${size} ${size + 12}">
      <defs>
        <filter id="shadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.3"/>
        </filter>
      </defs>
      <path d="M${size / 2} ${size + 12} L${size * 0.15} ${size * 0.35} Q0 0 ${size / 2} 0 Q${size} 0 ${size * 0.85} ${size * 0.35} Z"
        fill="${color}" stroke="white" stroke-width="1.5" filter="url(#shadow)"/>
      <circle cx="${size / 2}" cy="${size * 0.35}" r="${size * 0.18}" fill="white"/>
      <circle cx="${size / 2}" cy="${size * 0.35}" r="${size * 0.1}" fill="${color}"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [size, size + 12],
    iconAnchor: [size / 2, size + 12],
    popupAnchor: [0, -(size + 4)],
  });
}

function createNearbyIcon(color: string, size = 24) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="${color}" stroke="white" stroke-width="2"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 4)],
  });
}

// ─── Map Types ────────────────────────────────────────────────────

interface MapMarker {
  lat: number;
  lng: number;
  label: string;
  type?: string;
}

export interface GoogleMapProps {
  lat?: number;
  lng?: number;
  zoom?: number;
  markers?: MapMarker[];
  nearbyPlaces?: {
    name: string;
    type: string;
    lat: number;
    lng: number;
    distance: string;
    rating: number;
  }[];
  height?: string;
  className?: string;
  showNearbyToggle?: boolean;
}

// ─── Force map center update when props change ────────────────────

function MapUpdater({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  const prevRef = useRef({ lat, lng });

  useEffect(() => {
    if (prevRef.current.lat !== lat || prevRef.current.lng !== lng) {
      map.setView([lat, lng], zoom, { animate: true });
      prevRef.current = { lat, lng };
    }
  }, [lat, lng, zoom, map]);

  return null;
}

// ─── Main Map Component ───────────────────────────────────────────

export default function GoogleMapClient({
  lat = 12.9716,
  lng = 77.5946,
  zoom = 15,
  markers = [],
  nearbyPlaces = [],
  height = '300px',
  className = '',
  showNearbyToggle = false,
}: GoogleMapProps) {
  const [showNearby, setShowNearby] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Create icons only on the client
  const pgIcon = useMemo(() => createBrandIcon(BRANDING_COLOR, 36), []);
  const nearbyIcons = useMemo<Record<string, L.DivIcon>>(() => ({
    Hospital: createNearbyIcon('#EF4444', 22),
    Mall: createNearbyIcon('#8B5CF6', 22),
    Park: createNearbyIcon('#22C55E', 22),
    'Metro Station': createNearbyIcon('#F59E0B', 22),
    Restaurant: createNearbyIcon('#F97316', 22),
    ATM: createNearbyIcon('#06B6D4', 22),
    default: createNearbyIcon('#6B7280', 22),
  }), []);

  useEffect(() => {
    // Small delay to prevent SSR/hydration issues with Leaflet
    const timer = setTimeout(() => setMapReady(true), 50);
    return () => clearTimeout(timer);
  }, []);

  const center: [number, number] = useMemo(() => [lat, lng], [lat, lng]);

  // Combine main marker and custom markers
  const mainMarkers: MapMarker[] = useMemo(() => {
    if (markers.length > 0) return markers;
    return [{ lat, lng, label: 'PG Location' }];
  }, [markers, lat, lng]);

  if (!mapReady) {
    return (
      <div
        ref={containerRef}
        className={`rounded-xl overflow-hidden border border-gold/20 shadow-gold-sm bg-muted flex items-center justify-center ${className}`}
        style={{ height }}
      >
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <div className="size-8 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
          <span className="text-xs">Loading map...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className={`rounded-xl overflow-hidden border border-gold/20 shadow-gold-sm ${className}`}
        style={{ height }}
      >
        <MapContainer
          center={center}
          zoom={zoom}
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
          <MapUpdater lat={lat} lng={lng} zoom={zoom} />

          {/* Main PG marker */}
          {mainMarkers.map((marker, idx) => (
            <Marker
              key={`main-${idx}`}
              position={[marker.lat, marker.lng]}
              icon={pgIcon}
            >
              <Popup>
                <div className="text-sm font-semibold min-w-[120px]">{marker.label}</div>
                {marker.type && (
                  <div className="text-xs text-gray-500 mt-0.5">{marker.type}</div>
                )}
              </Popup>
            </Marker>
          ))}

          {/* Nearby places markers */}
          {showNearby &&
            nearbyPlaces.map((place, idx) => (
              <Marker
                key={`nearby-${idx}`}
                position={[place.lat, place.lng]}
                icon={nearbyIcons[place.type] || nearbyIcons.default}
              >
                <Popup>
                  <div className="text-sm font-semibold min-w-[140px]">{place.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{place.type}</div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-gray-500">{place.distance}</span>
                    <span className="text-xs font-medium text-amber-600">★ {place.rating}</span>
                  </div>
                </Popup>
              </Marker>
            ))}
        </MapContainer>
      </div>

      {/* Nearby places toggle */}
      {showNearbyToggle && nearbyPlaces.length > 0 && (
        <button
          onClick={() => setShowNearby((prev) => !prev)}
          className={`absolute top-3 right-3 z-[1000] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shadow-md transition-all ${
            showNearby
              ? 'bg-brand-teal text-white'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground hover:border-brand-teal/30'
          }`}
        >
          <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          {showNearby ? 'Hide Nearby' : `Show ${nearbyPlaces.length} Nearby`}
        </button>
      )}
    </div>
  );
}
