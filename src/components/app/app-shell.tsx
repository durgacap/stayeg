'use client';

import React, { useState } from 'react';
import { Settings } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppBottomNav, type AppTab } from './app-bottom-nav';
import { AppHome } from './app-home';
import { AppDashboard } from './app-dashboard';
import { AppTenants } from './app-tenants';
import { AppProfile } from './app-profile';

interface AppShellProps {
  isAppMode: boolean;
  onExitAppMode: () => void;
}

const screenVariants = {
  initial: { opacity: 0, x: 12 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
  exit: { opacity: 0, x: -12, transition: { duration: 0.15, ease: [0.4, 0, 1, 1] as [number, number, number, number] } },
};

const screens: Record<AppTab, React.ComponentType> = {
  home: AppHome,
  dashboard: AppDashboard,
  tenants: AppTenants,
  profile: AppProfile,
};

export function AppShell({ isAppMode, onExitAppMode }: AppShellProps) {
  const [activeTab, setActiveTab] = useState<AppTab>('home');

  if (!isAppMode) return null;

  const ActiveScreen = screens[activeTab];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-background">
      {/* Top Bar */}
      <header
        className="glass-header flex items-center justify-between px-4 h-14 shrink-0"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center size-8 rounded-lg bg-brand-teal text-white">
            <span className="text-sm font-black">S</span>
          </div>
          <span className="text-lg font-bold text-foreground tracking-tight">StayEg</span>
        </div>
        <button
          onClick={onExitAppMode}
          className="flex items-center justify-center size-10 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors min-h-[44px]"
          aria-label="Exit app mode"
        >
          <Settings className="size-5" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden pb-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            variants={screenVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="min-h-full"
          >
            <ActiveScreen />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <AppBottomNav activeTab={activeTab} onTabChange={setActiveTab} />
    </div>
  );
}
