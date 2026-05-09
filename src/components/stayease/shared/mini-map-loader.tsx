'use client';

import dynamic from 'next/dynamic';

const MiniMap = dynamic(() => import('./mini-map'), {
  ssr: false,
  loading: () => (
    <div className="bg-muted flex items-center justify-center animate-pulse rounded-lg">
      <div className="size-4 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
    </div>
  ),
});

export default MiniMap;
