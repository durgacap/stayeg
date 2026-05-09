'use client';

import React from 'react';
import { Building2, Users, IndianRupee, BedDouble, Plus, Banknote, AlertTriangle, QrCode } from 'lucide-react';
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

export function AppHome() {
  const currentUser = useAppStore((s) => s.currentUser);
  const firstName = currentUser?.name?.split(' ')[0] ?? 'Owner';
  const initial = firstName.charAt(0).toUpperCase();

  const stats = [
    { label: 'Total PGs', value: '3', icon: Building2, color: 'bg-brand-teal', textColor: 'text-white' },
    { label: 'Total Tenants', value: '47', icon: Users, color: 'bg-amber-500', textColor: 'text-white' },
    { label: 'Monthly Revenue', value: '₹2.85L', icon: IndianRupee, color: 'bg-emerald-500', textColor: 'text-white' },
    { label: 'Occupancy Rate', value: '78%', icon: BedDouble, color: 'bg-rose-500', textColor: 'text-white' },
  ];

  const quickActions = [
    { label: 'Add Room', icon: Plus, color: 'text-brand-teal', bg: 'bg-brand-teal-light' },
    { label: 'Collect Rent', icon: Banknote, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950' },
    { label: 'Raise Complaint', icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-950' },
    { label: 'QR Code', icon: QrCode, color: 'text-rose-600', bg: 'bg-rose-50 dark:bg-rose-950' },
  ];

  return (
    <motion.div
      className="flex flex-col gap-6 p-4"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Greeting Card */}
      <motion.div variants={itemVariants}>
        <div className="bg-card rounded-2xl p-5 shadow-soft border border-border">
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center size-12 rounded-full bg-brand-teal text-white text-lg font-bold shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-muted-foreground text-sm">Good morning</p>
              <h1 className="text-xl font-bold text-foreground truncate">
                Hello, {firstName} 👋
              </h1>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Stats Grid */}
      <motion.div variants={itemVariants}>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Overview
        </h2>
        <div className="grid grid-cols-2 gap-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-card rounded-2xl p-4 shadow-soft border border-border"
              >
                <div className="flex items-center gap-2 mb-3">
                  <div
                    className={`flex items-center justify-center size-9 rounded-xl ${stat.color} ${stat.textColor}`}
                  >
                    <Icon className="size-4" />
                  </div>
                </div>
                <p className="text-2xl font-bold text-foreground leading-tight">{stat.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Quick Actions */}
      <motion.div variants={itemVariants}>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                className="flex flex-col items-center gap-2 rounded-2xl bg-card p-3 shadow-soft border border-border tap-smooth min-h-[44px]"
              >
                <div
                  className={`flex items-center justify-center size-10 rounded-xl ${action.bg}`}
                >
                  <Icon className={`size-5 ${action.color}`} />
                </div>
                <span className="text-[11px] font-medium text-foreground leading-tight text-center">
                  {action.label}
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
