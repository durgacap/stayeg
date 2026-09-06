'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PWAInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    // Check if already dismissed or installed
    const dismissed = localStorage.getItem('stayeg-install-dismissed');
    if (dismissed === 'true') return;

    // Check if already running as PWA (standalone mode)
    if (window.matchMedia('(display-mode: standalone)').matches) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      // Small delay so it doesn't fight with splash screen
      setTimeout(() => setShowBanner(true), 3000);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'accepted') {
      setShowBanner(false);
      localStorage.setItem('stayeg-install-dismissed', 'true');
    }
    setInstallEvent(null);
  }, [installEvent]);

  const handleDismiss = useCallback(() => {
    setShowBanner(false);
    localStorage.setItem('stayeg-install-dismissed', 'true');
  }, []);

  return (
    <AnimatePresence>
      {showBanner && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="fixed bottom-20 left-3 right-3 z-50 max-w-md mx-auto"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {/* Gradient accent bar */}
            <div
              className="h-1 w-full"
              style={{
                background: 'linear-gradient(90deg, #1E40AF, #1D4ED8, #0E7490)',
              }}
            />

            <div className="p-4 flex items-start gap-3">
              {/* App Icon */}
              <div
                className="shrink-0 size-12 rounded-xl flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg, #1E40AF, #1D4ED8)',
                }}
              >
                <Building2 className="size-6 text-white" strokeWidth={1.5} />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Install StayEg App
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Add to home screen for faster access and offline support
                </p>

                {/* Buttons */}
                <div className="flex items-center gap-2 mt-3">
                  <Button
                    onClick={handleInstall}
                    size="sm"
                    className="h-9 px-4 text-xs font-semibold bg-gradient-to-r from-brand-deep to-brand-teal hover:opacity-90 text-white rounded-lg"
                  >
                    <Download className="size-3.5 mr-1.5" />
                    Install
                  </Button>
                  <Button
                    onClick={handleDismiss}
                    variant="ghost"
                    size="sm"
                    className="h-9 px-3 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 rounded-lg"
                  >
                    Not Now
                  </Button>
                </div>
              </div>

              {/* Close button */}
              <button
                onClick={handleDismiss}
                className="shrink-0 size-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors -mt-0.5"
                aria-label="Dismiss install prompt"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
