'use client';

import { Building2, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <div className="size-20 rounded-full bg-brand-teal/10 flex items-center justify-center mb-6">
        <Building2 className="size-10 text-brand-teal" />
      </div>
      <h1 className="text-4xl font-bold text-foreground mb-2">404</h1>
      <h2 className="text-xl font-semibold text-foreground mb-2">Page Not Found</h2>
      <p className="text-sm text-muted-foreground max-w-md mb-6">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Button onClick={() => window.location.href = '/'} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">
        <Home className="size-4 mr-2" />Back to Home
      </Button>
    </div>
  );
}
