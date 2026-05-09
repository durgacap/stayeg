'use client';

import React from 'react';
import { Home, LayoutDashboard, Users, User } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AppTab = 'home' | 'dashboard' | 'tenants' | 'profile';

interface AppBottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

const tabs: { id: AppTab; label: string; icon: React.ElementType }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tenants', label: 'Tenants', icon: Users },
  { id: 'profile', label: 'Profile', icon: User },
];

export function AppBottomNav({ activeTab, onTabChange }: AppBottomNavProps) {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 glass-nav shadow-float"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {/* Subtle top border */}
      <div className="h-px bg-border" />

      <div className="flex items-center justify-around h-16 px-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-2 transition-all duration-200 tap-smooth',
                isActive
                  ? 'bg-brand-teal text-white min-h-[44px]'
                  : 'text-muted-foreground hover:text-foreground min-h-[44px]'
              )}
              aria-label={tab.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="size-5" />
              <span className="text-[11px] font-medium leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
