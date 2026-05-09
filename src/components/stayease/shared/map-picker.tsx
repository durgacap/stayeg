'use client';

import dynamic from 'next/dynamic';

const MapPicker = dynamic(
  () => import('./map-picker-client'),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-10 bg-muted rounded-xl animate-pulse" />
        <div className="h-[280px] bg-muted rounded-xl animate-pulse flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <div className="size-8 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
            <span className="text-xs">Loading map picker...</span>
          </div>
        </div>
      </div>
    ),
  }
);

export default MapPicker;
