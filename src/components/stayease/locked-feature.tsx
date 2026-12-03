'use client';

/**
 * LockedFeature — a card that represents a capability which is fully designed
 * but intentionally held back from public release. Shows an animated
 * "we're improving this" notice with the roadmap tone StayEg uses everywhere.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarClock, Wallet, Store, MessageSquare, BarChart3, Video, Bot,
  Sparkles, ChevronDown, Lock, FlaskConical,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { FeatureLock } from '@/lib/feature-locks';

const ICONS: Record<FeatureLock['icon'], React.ComponentType<{ className?: string }>> = {
  calendar: CalendarClock, wallet: Wallet, store: Store, message: MessageSquare,
  chart: BarChart3, video: Video, bot: Bot, smart: Sparkles,
};

export default function LockedFeatureCard({ feature, compact = false }: { feature: FeatureLock; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const Icon = ICONS[feature.icon] || Lock;
  const isBeta = feature.status === 'BETA';

  return (
    <div className={`rounded-2xl border border-dashed border-border bg-muted/30 ${compact ? 'p-3' : 'p-4'} transition-colors hover:bg-muted/50`}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40 rounded-xl"
        aria-expanded={open}
        aria-label={`${feature.label} — ${isBeta ? 'in early access' : 'coming soon'}`}
      >
        <span className={`shrink-0 size-10 rounded-xl flex items-center justify-center ${isBeta ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : 'bg-brand-teal/10 text-brand-teal/80'}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground">{feature.label}</span>
            {isBeta ? (
              <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-300 border-0 gap-1 text-[10px]">
                <FlaskConical className="size-2.5" aria-hidden="true" /> Early access
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
                <Lock className="size-2.5" aria-hidden="true" /> Coming soon
              </Badge>
            )}
          </span>
          {!compact && (
            <span className="block text-xs text-muted-foreground mt-0.5 truncate">
              {isBeta ? 'Being improved in the open' : 'Built, polished, unlocking soon'}
            </span>
          )}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="shrink-0 text-muted-foreground">
          <ChevronDown className="size-4" aria-hidden="true" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="pt-3 pl-1 pr-2">
              <motion.p
                initial={{ y: 6 }}
                animate={{ y: 0 }}
                className="text-xs leading-relaxed text-muted-foreground flex gap-2"
              >
                <Sparkles className="size-3.5 shrink-0 mt-0.5 text-brand-teal" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-foreground">
                    {isBeta ? 'We are actively improving this feature. ' : 'We are working on this! '}
                  </span>
                  {feature.notice}
                </span>
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
