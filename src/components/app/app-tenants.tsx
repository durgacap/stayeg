'use client';

import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

type FilterChip = 'all' | 'active' | 'pending' | 'overdue';

interface Tenant {
  id: string;
  name: string;
  room: string;
  rent: number;
  status: 'Paid' | 'Overdue' | 'Pending';
  avatarColor: string;
}

const tenants: Tenant[] = [
  { id: '1', name: 'Rahul Sharma', room: 'Room 301', rent: 12000, status: 'Paid', avatarColor: 'bg-brand-teal' },
  { id: '2', name: 'Amit Kumar', room: 'Room 205', rent: 9500, status: 'Overdue', avatarColor: 'bg-rose-500' },
  { id: '3', name: 'Vikram Singh', room: 'Room 102', rent: 14000, status: 'Paid', avatarColor: 'bg-emerald-500' },
  { id: '4', name: 'Deepak Patel', room: 'Room 410', rent: 11000, status: 'Pending', avatarColor: 'bg-amber-500' },
];

const statusStyles: Record<string, string> = {
  Paid: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
  Overdue: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400',
  Pending: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
};

const filterChips: { id: FilterChip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'pending', label: 'Pending' },
  { id: 'overdue', label: 'Overdue' },
];

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.08 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
};

export function AppTenants() {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterChip>('all');

  const filtered = tenants.filter((t) => {
    const matchesSearch = t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.room.toLowerCase().includes(search.toLowerCase());
    const matchesFilter =
      activeFilter === 'all' ||
      (activeFilter === 'active' && t.status === 'Paid') ||
      (activeFilter === 'pending' && t.status === 'Pending') ||
      (activeFilter === 'overdue' && t.status === 'Overdue');
    return matchesSearch && matchesFilter;
  });

  return (
    <motion.div
      className="flex flex-col gap-4 p-4"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Search Bar */}
      <motion.div variants={itemVariants}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search tenants..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 rounded-xl h-11 bg-card border-border"
          />
        </div>
      </motion.div>

      {/* Filter Chips */}
      <motion.div variants={itemVariants} className="flex gap-2 overflow-x-auto scrollbar-hide">
        {filterChips.map((chip) => (
          <button
            key={chip.id}
            onClick={() => setActiveFilter(chip.id)}
            className={cn(
              'shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 tap-smooth',
              activeFilter === chip.id
                ? 'bg-brand-teal text-white'
                : 'bg-card text-muted-foreground border border-border hover:text-foreground'
            )}
            style={{ minHeight: 44 }}
          >
            {chip.label}
          </button>
        ))}
      </motion.div>

      {/* Tenant Cards */}
      <div className="flex flex-col gap-3">
        {filtered.map((tenant) => {
          const initial = tenant.name.charAt(0).toUpperCase();
          return (
            <motion.div
              key={tenant.id}
              variants={itemVariants}
              className="bg-card rounded-2xl p-4 shadow-soft border border-border"
            >
              <div className="flex items-center gap-3">
                {/* Avatar */}
                <div
                  className={cn(
                    'flex items-center justify-center size-11 rounded-full text-white font-bold text-sm shrink-0',
                    tenant.avatarColor
                  )}
                >
                  {initial}
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {tenant.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{tenant.room}</p>
                </div>
                {/* Status */}
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <Badge
                    variant="outline"
                    className={cn(
                      'border-0 text-[11px] px-2.5 py-0.5',
                      statusStyles[tenant.status]
                    )}
                  >
                    {tenant.status}
                  </Badge>
                  <p className="text-xs font-medium text-foreground">
                    ₹{tenant.rent.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12">
            <p className="text-sm text-muted-foreground">No tenants found</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
