'use client';

import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const BRAND_COLOR = '#2563EB';

function createPinIcon(color = BRAND_COLOR, size = 28) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 10}" viewBox="0 0 ${size} ${size + 10}">
      <path d="M${size / 2} ${size + 10} L${size * 0.15} ${size * 0.35} Q0 0 ${size / 2} 0 Q${size} 0 ${size * 0.85} ${size * 0.35} Z"
        fill="${color}" stroke="white" stroke-width="1.5"/>
      <circle cx="${size / 2}" cy="${size * 0.35}" r="${size * 0.16}" fill="white"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [size, size + 10],
    iconAnchor: [size / 2, size + 10],
  });
}

export interface MiniMapProps {
  lat: number;
  lng: number;
  name?: string;
  height?: string;
  className?: string;
  zoom?: number;
  interactive?: boolean;
}

export default function MiniMap({
  lat,
  lng,
  name = 'PG Location',
  height = '120px',
  className = '',
  zoom = 15,
  interactive = false,
}: MiniMapProps) {
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMapReady(true), 50);
    return () => clearTimeout(timer);
  }, []);

  const pinIcon = useMemo(() => createPinIcon(BRAND_COLOR, 28), []);
  const center: [number, number] = useMemo(() => [lat, lng], [lat, lng]);

  if (!mapReady) {
    return (
      <div
        className={`bg-muted flex items-center justify-center ${className}`}
        style={{ height }}
      >
        <div className="size-4 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={interactive}
        zoomControl={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        className="w-full h-full"
        style={{ minHeight: height }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {interactive && <ZoomControl position="bottomright" />}
        <Marker position={center} icon={pinIcon} />
      </MapContainer>
    </div>
  );
}
