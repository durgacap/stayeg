'use client';

import React from 'react';
import {
  Building2,
  CreditCard,
  Bell,
  MessageSquare,
  Info,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';
import { motion } from 'framer-motion';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
};

const settingsItems = [
  { id: 'pg-details', label: 'PG Details', icon: Building2 },
  { id: 'payment-settings', label: 'Payment Settings', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'help-support', label: 'Help & Support', icon: MessageSquare },
  { id: 'about', label: 'About StayEg', icon: Info },
];

export function AppProfile() {
  const currentUser = useAppStore((s) => s.currentUser);
  const logout = useAppStore((s) => s.logout);
  const showToast = useAppStore((s) => s.showToast);

  const firstName = currentUser?.name ?? 'User';
  const email = currentUser?.email ?? 'user@stayeg.com';
  const initial = firstName.charAt(0).toUpperCase();

  const handleLogout = () => {
    logout();
    showToast('Logged out successfully');
  };

  return (
    <motion.div
      className="flex flex-col gap-6 p-4"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Profile Header */}
      <motion.div variants={itemVariants}>
        <div className="bg-card rounded-2xl p-6 shadow-soft border border-border">
          <div className="flex flex-col items-center text-center">
            {/* Avatar */}
            <div className="flex items-center justify-center size-20 rounded-full bg-brand-teal text-white text-2xl font-bold mb-3">
              {initial}
            </div>
            <h1 className="text-xl font-bold text-foreground">{firstName}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{email}</p>
            <Badge
              variant="outline"
              className="mt-3 border-brand-teal/30 text-brand-teal text-xs"
            >
              Owner
            </Badge>
          </div>
        </div>
      </motion.div>

      {/* Settings List */}
      <motion.div variants={itemVariants}>
        <div className="bg-card rounded-2xl shadow-soft border border-border overflow-hidden">
          {settingsItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <React.Fragment key={item.id}>
                <button
                  className="flex items-center gap-3 w-full px-4 py-3.5 transition-colors hover:bg-muted/50 active:bg-muted min-h-[44px]"
                >
                  <div className="flex items-center justify-center size-9 rounded-xl bg-muted shrink-0">
                    <Icon className="size-4 text-foreground" />
                  </div>
                  <span className="flex-1 text-sm font-medium text-foreground text-left">
                    {item.label}
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
                {idx < settingsItems.length - 1 && <Separator />}
              </React.Fragment>
            );
          })}

          <Separator />

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-4 py-3.5 transition-colors hover:bg-destructive/5 active:bg-destructive/10 min-h-[44px]"
          >
            <div className="flex items-center justify-center size-9 rounded-xl bg-destructive/10 shrink-0">
              <LogOut className="size-4 text-destructive" />
            </div>
            <span className="flex-1 text-sm font-medium text-destructive text-left">
              Log Out
            </span>
            <ChevronRight className="size-4 text-destructive/50" />
          </button>
        </div>
      </motion.div>

      {/* App Version */}
      <motion.div variants={itemVariants}>
        <p className="text-center text-xs text-muted-foreground">
          StayEg v1.0.0
        </p>
      </motion.div>
    </motion.div>
  );
}
