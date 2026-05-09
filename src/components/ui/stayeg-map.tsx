'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Navigation, Plus, Minus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
  MapControl,
  useMap,
} from '@vis.gl/react-google-maps';
import type { ControlPosition } from '@vis.gl/react-google-maps';

// MAP: Reusable StayeG Map component with graceful fallback when no API key

// ============================
// Types
// ============================
export interface StayeGMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  type?: 'pg' | 'metro' | 'hospital' | 'restaurant' | 'mall' | 'park' | 'gym' | 'bank' | 'pharmacy' | 'you' | 'default';
  onClick?: () => void;
}

export interface StayeGMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: StayeGMarker[];
  className?: string;
  height?: string;
  onMarkerClick?: (marker: StayeGMarker) => void;
}

// ============================
// Constants
// ============================
const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

// MAP: Color scheme for different marker types
const MARKER_COLORS: Record<string, { bg: string; border: string; ring: string; glyph: string }> = {
  pg: { bg: '#2563EB', border: '#1E40AF', ring: '#2563EB30', glyph: '#FFFFFF' },
  you: { bg: '#2563EB', border: '#1E40AF', ring: '#2563EB40', glyph: '#FFFFFF' },
  metro: { bg: '#3B82F6', border: '#2563EB', ring: '#3B82F630', glyph: '#FFFFFF' },
  hospital: { bg: '#EF4444', border: '#DC2626', ring: '#EF444430', glyph: '#FFFFFF' },
  restaurant: { bg: '#2563EB', border: '#1E40AF', ring: '#2563EB30', glyph: '#FFFFFF' },
  mall: { bg: '#A855F7', border: '#9333EA', ring: '#A855F730', glyph: '#FFFFFF' },
  park: { bg: '#22C55E', border: '#16A34A', ring: '#22C55E30', glyph: '#FFFFFF' },
  gym: { bg: '#6B7280', border: '#4B5563', ring: '#6B728030', glyph: '#FFFFFF' },
  bank: { bg: '#14B8A6', border: '#0D9488', ring: '#14B8A630', glyph: '#FFFFFF' },
  pharmacy: { bg: '#EC4899', border: '#DB2777', ring: '#EC489930', glyph: '#FFFFFF' },
  default: { bg: '#6B7280', border: '#4B5563', ring: '#6B728030', glyph: '#FFFFFF' },
};

function getMarkerColor(type?: string) {
  return MARKER_COLORS[type || 'default'] || MARKER_COLORS.default;
}

// ============================
// Custom Zoom Controls
// ============================
// MAP: Custom zoom control component styled to match StayeG branding
function ZoomControls() {
  const map = useMap();

  const handleZoomIn = useCallback(() => {
    const currentZoom = map?.getZoom() || 14;
    map?.setZoom(currentZoom + 1);
  }, [map]);

  const handleZoomOut = useCallback(() => {
    const currentZoom = map?.getZoom() || 14;
    map?.setZoom(currentZoom - 1);
  }, [map]);

  return (
    <div className="flex flex-col gap-1">
      <Button
        size="icon"
        variant="outline"
        className="size-9 rounded-xl border-border/80 bg-background/95 shadow-md hover:bg-muted/90 text-foreground"
        onClick={handleZoomIn}
      >
        <Plus className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        className="size-9 rounded-xl border-border/80 bg-background/95 shadow-md hover:bg-muted/90 text-foreground"
        onClick={handleZoomOut}
      >
        <Minus className="size-4" />
      </Button>
    </div>
  );
}

// ============================
// Loading Skeleton
// ============================
// MAP: Skeleton shown while the map is loading
function MapSkeleton({ height }: { height: string }) {
  return (
    <div
      className="w-full rounded-2xl overflow-hidden border border-border bg-muted/30"
      style={{ height }}
    >
      <Skeleton className="w-full h-full rounded-2xl" />
    </div>
  );
}

// ============================
// Fallback Placeholder
// ============================
// MAP: Beautiful static map fallback shown when no Google Maps API key is available
function MapFallback({ center, markers, height }: { center: { lat: number; lng: number }; markers?: StayeGMarker[]; height: string }) {
  // MAP: Normalize marker positions to fit within the placeholder bounds
  const normalizedMarkers = (markers || []).map((marker) => {
    const offsetX = ((marker.lng - center.lng) / 0.1) * 35;
    const offsetY = ((marker.lat - center.lat) / 0.08) * -35;
    return {
      ...marker,
      x: Math.max(10, Math.min(85, 50 + offsetX)),
      y: Math.max(10, Math.min(85, 50 + offsetY)),
    };
  });

  return (
    <div
      className="relative w-full rounded-2xl overflow-hidden border border-border"
      style={{ height }}
    >
      {/* MAP: Gradient background simulating a map */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-emerald-50/50" />

      {/* MAP: Grid pattern simulating streets */}
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="stayeg-map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#CBD5E1" strokeWidth="0.4" opacity="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#stayeg-map-grid)" />

        {/* MAP: Simulated major roads */}
        <line x1="8%" y1="35%" x2="92%" y2="35%" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
        <line x1="8%" y1="62%" x2="92%" y2="62%" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
        <line x1="28%" y1="8%" x2="28%" y2="92%" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
        <line x1="65%" y1="8%" x2="65%" y2="92%" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
        <line x1="10%" y1="15%" x2="90%" y2="80%" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
        <line x1="90%" y1="15%" x2="10%" y2="80%" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />

        {/* MAP: Simulated ring road */}
        <ellipse cx="48%" cy="50%" rx="38%" ry="35%" fill="none" stroke="#94A3B8" strokeWidth="2" strokeDasharray="6 3" opacity="0.3" />

        {/* MAP: Simulated parks/greenery */}
        <ellipse cx="40%" cy="42%" rx="7%" ry="5%" fill="#86EFAC" opacity="0.15" />
        <ellipse cx="72%" cy="28%" rx="5%" ry="4%" fill="#86EFAC" opacity="0.12" />
        <circle cx="22%" cy="68%" r="3.5%" fill="#86EFAC" opacity="0.15" />

        {/* MAP: Simulated water body */}
        <ellipse cx="78%" cy="72%" rx="8%" ry="5%" fill="#93C5FD" opacity="0.12" />
      </svg>

      {/* MAP: Pin markers on the placeholder */}
      {normalizedMarkers.map((marker, i) => {
        const colors = getMarkerColor(marker.type);
        const isYou = marker.type === 'you';
        return (
          <motion.div
            key={marker.id}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.08, type: 'spring', stiffness: 260, damping: 20 }}
            className="absolute flex flex-col items-center z-10"
            style={{ left: `${marker.x}%`, top: `${marker.y}%`, transform: 'translate(-50%, -100%)' }}
          >
            {/* MAP: Pin shape */}
            <div className="relative">
              <div
                className="size-8 rounded-full flex items-center justify-center shadow-lg"
                style={{
                  backgroundColor: colors.bg,
                  border: `2.5px solid ${colors.border}`,
                  boxShadow: `0 2px 8px ${colors.ring}`,
                }}
              >
                {isYou ? (
                  <div className="size-3 bg-white rounded-full" />
                ) : (
                  <MapPin className="size-3.5" style={{ color: colors.glyph }} />
                )}
              </div>
              {/* MAP: Pin point */}
              <div
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 rounded-sm"
                style={{ backgroundColor: colors.border }}
              />
            </div>
            {/* MAP: Label */}
            <div
              className="mt-1.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold whitespace-nowrap shadow-sm"
              style={{
                backgroundColor: isYou ? colors.bg : '#FFFFFF',
                color: isYou ? colors.glyph : '#334155',
                border: isYou ? 'none' : `1px solid ${colors.border}20`,
              }}
            >
              {marker.label}
            </div>
          </motion.div>
        );
      })}

      {/* MAP: Compass indicator */}
      <div className="absolute top-3 right-3 bg-background/90 backdrop-blur-sm rounded-xl p-2 shadow-sm border border-border/50">
        <Navigation className="size-4 text-muted-foreground" />
      </div>

      {/* Static map view — no hover overlay for production users.
          The placeholder shows approximate marker positions for reference.
          Real interactive maps require a Google Maps API key configured by the platform. */}
      <div className="absolute bottom-3 left-3 bg-background/90 backdrop-blur-sm rounded-lg px-2.5 py-1.5 shadow-sm border border-border/50 flex items-center gap-1.5">
        <MapPin className="size-3.5 text-brand-teal" />
        <span className="text-[11px] text-muted-foreground font-medium">
          {markers?.length || 0} location{markers?.length !== 1 ? 's' : ''} shown
        </span>
      </div>
    </div>
  );
}

// ============================
// Inner Map (wrapped in APIProvider)
// ============================
// MAP: Actual Google Maps rendered inside APIProvider
function GoogleMapView({
  center,
  zoom,
  markers,
  onMarkerClick,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  markers?: StayeGMarker[];
  onMarkerClick?: (marker: StayeGMarker) => void;
}) {
  const [activeMarker, setActiveMarker] = useState<StayeGMarker | null>(null);

  const handleMarkerClick = useCallback(
    (marker: StayeGMarker) => {
      setActiveMarker(activeMarker?.id === marker.id ? null : marker);
      onMarkerClick?.(marker);
    },
    [activeMarker, onMarkerClick]
  );

  return (
    <Map
      defaultCenter={center}
      defaultZoom={zoom}
      mapId="stayeg-map"
      gestureHandling="greedy"
      disableDefaultUI
      mapTypeId="roadmap"
      className="w-full h-full"
      style={{ borderRadius: '1rem' }}
    >
      {/* MAP: Custom zoom controls on the right side */}
      <MapControl position={"RIGHT_BOTTOM" as unknown as ControlPosition}>
        <ZoomControls />
      </MapControl>

      {/* MAP: Render all markers */}
      {markers?.map((marker) => {
        const colors = getMarkerColor(marker.type);
        const isYou = marker.type === 'you';

        return (
          <AdvancedMarker
            key={marker.id}
            position={{ lat: marker.lat, lng: marker.lng }}
            title={marker.label}
            onClick={() => handleMarkerClick(marker)}
          >
            <div
              className="flex items-center justify-center shadow-lg cursor-pointer transition-transform hover:scale-110"
              style={{
                width: isYou ? '36px' : '32px',
                height: isYou ? '36px' : '32px',
                borderRadius: '50%',
                backgroundColor: colors.bg,
                border: `2.5px solid ${colors.border}`,
                boxShadow: `0 2px 10px ${colors.ring}`,
              }}
            >
              {isYou ? (
                <div className="size-3 bg-white rounded-full" />
              ) : (
                <MapPin className="size-3.5" style={{ color: colors.glyph }} />
              )}
            </div>
          </AdvancedMarker>
        );
      })}

      {/* MAP: Info window for the active marker */}
      {activeMarker && (
        <InfoWindow
          position={{ lat: activeMarker.lat, lng: activeMarker.lng }}
          pixelOffset={[0, -40] as [number, number]}
          onCloseClick={() => setActiveMarker(null)}
        >
          <div className="px-1 py-1">
            <div className="flex items-center gap-2 mb-1">
              <MapPin className="size-3.5 text-brand-teal" />
              <span className="font-semibold text-sm text-gray-900">{activeMarker.label}</span>
            </div>
            {activeMarker.type && activeMarker.type !== 'default' && (
              <span className="text-xs text-gray-500 capitalize">{activeMarker.type}</span>
            )}
          </div>
        </InfoWindow>
      )}
    </Map>
  );
}

// ============================
// Main StayeGMap Component
// ============================
export default function StayeGMap({
  center,
  zoom = 14,
  markers = [],
  className = '',
  height = '400px',
  onMarkerClick,
}: StayeGMapProps) {
  const [isLoaded, setIsLoaded] = useState(false);

  // MAP: Show skeleton while map loads
  const handleMapLoad = useCallback(() => {
    // Small delay for smooth transition
    setTimeout(() => setIsLoaded(true), 300);
  }, []);

  // MAP: No API key — show beautiful fallback placeholder
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className={className}
      >
        <MapFallback center={center} markers={markers} height={height} />
      </motion.div>
    );
  }

  // MAP: With API key — render real Google Maps
  return (
    <div className={`relative ${className}`} style={{ height }}>
      {!isLoaded && <MapSkeleton height={height} />}
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} onLoad={handleMapLoad}>
        <div
          className="w-full h-full rounded-2xl overflow-hidden border border-border shadow-sm"
          style={{ opacity: isLoaded ? 1 : 0, transition: 'opacity 0.3s ease' }}
        >
          <GoogleMapView
            center={center}
            zoom={zoom}
            markers={markers}
            onMarkerClick={onMarkerClick}
          />
        </div>
      </APIProvider>
    </div>
  );
}

// MAP: Utility to pan/zoom to a specific location (exposed for parent components)
export function useStayeGMap() {
  return useMap();
}
