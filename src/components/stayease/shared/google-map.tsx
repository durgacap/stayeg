'use client';

import dynamic from 'next/dynamic';

// Leaflet requires `window` at import time, so we must skip SSR entirely.
const GoogleMap = dynamic(
  () => import('./google-map-client'),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl overflow-hidden border border-gold/20 shadow-gold-sm bg-muted flex items-center justify-center h-[300px]">
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <div className="size-8 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
          <span className="text-xs">Loading map...</span>
        </div>
      </div>
    ),
  }
);

export default GoogleMap;
