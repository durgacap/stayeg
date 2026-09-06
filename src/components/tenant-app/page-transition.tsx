'use client';

import { useMemo } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useAppStore } from '@/store/use-app-store';
import { shouldAnimate } from '@/lib/animations';
import type { AppView } from '@/lib/types';

interface PageTransitionProps {
  children: React.ReactNode;
  /** The current view key — used as AnimatePresence key */
  viewKey: AppView;
}

// Duration for slide transitions (ms → seconds)
const SLIDE_DURATION = 0.25;

/**
 * PageTransition wraps page content and animates view changes
 * with directional slides: left for forward navigation, right for back.
 *
 * Direction is inferred from viewHistory:
 * - If the new viewKey exists in history, we're navigating backward (slide right → direction = -1)
 * - Otherwise we're navigating forward (slide left → direction = 1)
 */
export default function PageTransition({ children, viewKey }: PageTransitionProps) {
  const viewHistory = useAppStore((s) => s.viewHistory);

  // -1 = back (slide from right), 1 = forward (slide from left)
  const direction = useMemo(() => {
    return viewHistory.includes(viewKey) ? -1 : 1;
  }, [viewKey, viewHistory]);

  const animate = shouldAnimate();

  const variants: Variants = {
    initial: {
      opacity: 0,
      x: animate ? direction * 40 : 0,
    },
    animate: {
      opacity: 1,
      x: 0,
      transition: {
        duration: animate ? SLIDE_DURATION : 0,
        ease: 'easeOut' as const,
      },
    },
    exit: {
      opacity: 0,
      x: animate ? -direction * 40 : 0,
      transition: {
        duration: animate ? SLIDE_DURATION * 0.6 : 0,
        ease: 'easeOut' as const,
      },
    },
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="w-full"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
