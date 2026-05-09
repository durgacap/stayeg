'use client';

import React from 'react';
import { TrendingUp, ArrowUpRight, Clock } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { motion } from 'framer-motion';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.07, delayChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
};

const recentActivities = [
  {
    id: '1',
    description: 'New tenant joined Room 301',
    time: '2h ago',
    dotColor: 'bg-emerald-500',
  },
  {
    id: '2',
    description: 'Rent collected for Room 205',
    time: '5h ago',
    dotColor: 'bg-brand-teal',
  },
  {
    id: '3',
    description: 'Maintenance request #42 resolved',
    time: '1d ago',
    dotColor: 'bg-amber-500',
  },
  {
    id: '4',
    description: 'New booking from Priya S.',
    time: '2d ago',
    dotColor: 'bg-rose-500',
  },
];

export function AppDashboard() {
  return (
    <motion.div
      className="flex flex-col gap-6 p-4"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Revenue Card */}
      <motion.div variants={itemVariants}>
        <div className="bg-card rounded-2xl p-5 shadow-soft border border-border">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center size-9 rounded-xl bg-brand-teal text-white">
                <TrendingUp className="size-4" />
              </div>
              <h2 className="text-sm font-semibold text-muted-foreground">Monthly Revenue</h2>
            </div>
            <div className="flex items-center gap-1 text-emerald-500 text-xs font-medium">
              <ArrowUpRight className="size-3" />
              <span>+12%</span>
            </div>
          </div>
          <p className="text-3xl font-bold text-foreground tracking-tight">₹2,85,000</p>
          <p className="text-xs text-muted-foreground mt-1">from last month</p>
        </div>
      </motion.div>

      {/* Recent Activity */}
      <motion.div variants={itemVariants}>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Recent Activity
        </h2>
        <div className="bg-card rounded-2xl shadow-soft border border-border divide-y divide-border">
          {recentActivities.map((activity) => (
            <div
              key={activity.id}
              className="flex items-start gap-3 px-4 py-3.5"
            >
              {/* Dot indicator */}
              <div className="flex flex-col items-center pt-1.5">
                <div className={`size-2 rounded-full ${activity.dotColor} shrink-0`} />
              </div>
              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground leading-snug">
                  {activity.description}
                </p>
                <div className="flex items-center gap-1 mt-1">
                  <Clock className="size-3 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{activity.time}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Occupancy Overview */}
      <motion.div variants={itemVariants}>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Occupancy Overview
        </h2>
        <div className="bg-card rounded-2xl p-5 shadow-soft border border-border">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-foreground">Bed Occupancy</p>
            <p className="text-sm font-bold text-brand-teal">78%</p>
          </div>
          <Progress value={78} className="h-3 [&>[data-slot=progress-indicator]]:bg-brand-teal" />
          <p className="text-xs text-muted-foreground mt-2">24 of 31 beds occupied</p>
        </div>
      </motion.div>
    </motion.div>
  );
}
