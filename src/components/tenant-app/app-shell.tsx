'use client';

import { useState, useCallback, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/use-app-store';
import SplashScreen from './splash-screen';
import PWAInstallPrompt from './pwa-install-prompt';
import PageTransition from './page-transition';
import type { AppView } from '@/lib/types';

interface AppShellProps {
  children: ReactNode;
  /** The active view key — passed to PageTransition for directional animation */
  viewKey?: AppView;
}

/**
 * Reads localStorage once at module level to determine splash visibility.
 * Safe because this only runs client-side via 'use client'.
 */
function getInitialSplashState(): { showSplash: boolean; splashDone: boolean } {
  if (typeof window === 'undefined') {
    return { showSplash: false, splashDone: false };
  }
  const splashSeen = localStorage.getItem('stayeg-splash-seen');
  if (splashSeen === 'true') {
    return { showSplash: false, splashDone: true };
  }
  return { showSplash: true, splashDone: false };
}

/**
 * AppShell — Main wrapper for the tenant mobile app.
 *
 * Features:
 * - Splash screen on first load (localStorage guard)
 * - Safe-area status bar padding at top
 * - Page transitions via PageTransition wrapper
 * - PWA install prompt
 * - Haptic-like tap feedback (whileTap scale 0.97)
 */
export default function AppShell({ children, viewKey }: AppShellProps) {
  const [splashState, setSplashState] = useState(getInitialSplashState);

  const onSplashComplete = useCallback(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('stayeg-splash-seen', 'true');
    }
    // Hide splash, then after a short delay reveal the main app
    setSplashState({ showSplash: false, splashDone: false });
    setTimeout(() => {
      setSplashState({ showSplash: false, splashDone: true });
    }, 400);
  }, []);

  const showSplash = splashState.showSplash && !splashState.splashDone;

  return (
    <div className="relative min-h-[100dvh] w-full max-w-md mx-auto bg-background overflow-hidden">
      {/* ── Splash Screen ── */}
      <AnimatePresence>
        {showSplash && (
          <SplashScreen onComplete={onSplashComplete} />
        )}
      </AnimatePresence>

      {/* ── Main App Content ── */}
      <AnimatePresence>
        {splashState.splashDone && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="flex flex-col min-h-[100dvh]"
          >
            {/* ── Android-style Status Bar Area ── */}
            <div
              className="shrink-0"
              style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
            >
              <div
                className="h-7 flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg, #1E40AF, #1D4ED8)',
                }}
              >
                <span className="text-[10px] text-white/60 font-medium tracking-wider">
                  STAYEG
                </span>
              </div>
            </div>

            {/* ── Page Content with Transition ── */}
            <main className="flex-1 overflow-y-auto overflow-x-clip overscroll-y-contain">
              {viewKey ? (
                <PageTransition viewKey={viewKey}>
                  <motion.div
                    whileTap={{ scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className="min-h-full"
                  >
                    {children}
                  </motion.div>
                </PageTransition>
              ) : (
                <>{children}</>
              )}
            </main>

            {/* ── PWA Install Prompt ── */}
            <PWAInstallPrompt />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
