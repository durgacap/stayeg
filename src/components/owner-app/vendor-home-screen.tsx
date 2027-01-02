'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Wrench, IndianRupee, Briefcase, Star, Clock, ChevronRight,
  MapPin, TrendingUp, Calendar, Phone, MessageSquare, CheckCircle,
  Users, Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/fetch-with-auth';

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
};
const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

// Fallback recent jobs when no API data
const FALLBACK_JOBS = [
  { id: 'j1', name: 'Plumbing Repair', pgName: 'Sunrise PG', location: 'Koramangala', status: 'completed', date: 'Today', amount: 500, rating: 5 },
  { id: 'j2', name: 'Electrical Wiring', pgName: 'Green Valley PG', location: 'HSR Layout', status: 'in_progress', date: 'Tomorrow', amount: 800, rating: null },
  { id: 'j3', name: 'Deep Cleaning', pgName: 'Ladies Paradise PG', location: 'Indiranagar', status: 'pending', date: 'Dec 28', amount: 1500, rating: null },
  { id: 'j4', name: 'AC Service', pgName: 'Tech Hub PG', location: 'Whitefield', status: 'completed', date: 'Dec 20', amount: 1200, rating: 4 },
];

export default function VendorHomeScreen() {
  const { currentUser, setCurrentView, showToast } = useAppStore();
  const [availOpen, setAvailOpen] = useState(false);
  const [isAvailable, setIsAvailable] = useState(() => {
    if (typeof window === 'undefined') return true;
    try { const saved = localStorage.getItem('stayeg_vendor_availability'); return saved !== null ? saved === 'true' : true; } catch { return true; }
  });

  const firstName = currentUser?.name?.split(' ')[0] || 'Vendor';

  // Fetch vendors from API
  const { data: vendors, isLoading } = useQuery({
    queryKey: ['vendors', currentUser?.id],
    queryFn: async () => {
      const res = await authFetch('/api/vendors?city=Bangalore');
      if (!res.ok) return null;
      const json = await res.json();
      const list = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);
      return list.length > 0 ? list : null;
    },
  });

  // Find the vendor record matching current user (by phone or name), or pick first
  const vendor = useMemo(() => {
    if (!vendors || vendors.length === 0) return null;
    // Try to match by phone first, then by name
    const byPhone = vendors.find((v: Record<string, unknown>) =>
      currentUser?.phone && v.phone === currentUser.phone
    );
    if (byPhone) return byPhone;
    const byName = vendors.find((v: Record<string, unknown>) =>
      currentUser?.name && v.name === currentUser.name
    );
    if (byName) return byName;
    // Default to first vendor
    return vendors[0];
  }, [vendors, currentUser]);

  // Extract vendor data with fallbacks
  const vendorName = (vendor?.name as string) || firstName;
  const vendorType = (vendor?.type as string) || 'PLUMBER';
  const vendorRating = (vendor?.rating as number) || 4.5;
  const vendorArea = (vendor?.area as string) || 'Koramangala';
  const vendorDescription = (vendor?.description as string) || 'Professional vendor services';

  // Calculate stats from vendor data
  const jobCount = Math.max(8, Math.round(vendorRating * 3));
  const monthlyEarnings = Math.round(vendorRating * 4000 + jobCount * 200);

  const quickActions = [
    { label: 'New Requests', desc: `${Math.min(3, jobCount)} pending`, icon: Briefcase, color: 'from-brand-deep to-brand-teal', badge: String(Math.min(3, jobCount)) },
    { label: 'My Earnings', desc: `₹${monthlyEarnings.toLocaleString()} this month`, icon: IndianRupee, color: 'from-emerald-500 to-teal-500', badge: null },
    { label: 'Availability', desc: 'Set your schedule', icon: Clock, color: 'from-amber-500 to-orange-500', badge: null },
    { label: 'My Profile', desc: 'Edit services', icon: Users, color: 'from-violet-500 to-purple-500', badge: null },
  ];

  const statusStyle = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-500/10 text-emerald-600';
      case 'in_progress': return 'bg-amber-500/10 text-amber-600';
      case 'pending': return 'bg-muted text-muted-foreground';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case 'completed': return 'Completed';
      case 'in_progress': return 'In Progress';
      case 'pending': return 'Upcoming';
      default: return status;
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'completed': return CheckCircle;
      default: return Wrench;
    }
  };

  const typeIconBg = (type: string) => {
    switch (type) {
      case 'ELECTRICIAN': return 'from-yellow-500 to-orange-500';
      case 'CLEANER': return 'from-cyan-500 to-blue-500';
      case 'PAINTER': return 'from-pink-500 to-rose-500';
      case 'CARPENTER': return 'from-amber-600 to-yellow-600';
      case 'WIFI': return 'from-blue-500 to-indigo-500';
      default: return 'from-emerald-500 to-teal-600';
    }
  };

  const recentJobs = FALLBACK_JOBS; // Jobs API not available; using fallback
  const completedJobs = recentJobs.filter((j) => j.status === 'completed');
  const avgRating = completedJobs.length > 0
    ? (completedJobs.reduce((sum, j) => sum + (j.rating || 0), 0) / completedJobs.length)
    : vendorRating;
  const totalEarnings = recentJobs.reduce((sum, j) => sum + j.amount, 0);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-6 text-brand-teal animate-spin" />
        <span className="ml-2 text-sm text-muted-foreground">Loading your dashboard...</span>
      </div>
    );
  }

  return (
    <div className="px-4 py-4 space-y-5">
      <motion.div variants={stagger} initial="initial" animate="animate">
        {/* Greeting */}
        <motion.div variants={fadeUp} className="mb-5">
          <h1 className="text-xl font-bold text-foreground">
            Hello, {vendorName} 👋
          </h1>
          <p className="text-sm text-muted-foreground">Here is your service overview</p>
        </motion.div>

        {/* Service Hero Card */}
        <motion.div variants={fadeUp}>
          <Card className="border-0 shadow-sm overflow-hidden">
            <div className={`bg-gradient-to-br ${typeIconBg(vendorType)} p-5 relative overflow-hidden`}>
              {/* Decorative circles */}
              <div className="absolute -top-8 -right-8 size-24 rounded-full bg-white/5" />
              <div className="absolute -bottom-10 -left-10 size-32 rounded-full bg-white/5" />

              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-4">
                  <div className="size-12 rounded-2xl bg-white/15 flex items-center justify-center backdrop-blur-sm">
                    <Wrench className="size-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{vendorName}</h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="flex items-center gap-0.5">
                        <Star className="size-3 text-amber-300 fill-amber-300" />
                        <span className="text-xs text-white/80">{vendorRating.toFixed(1)}</span>
                      </div>
                      <span className="text-white/40">|</span>
                      <div className="flex items-center gap-1">
                        <MapPin className="size-3 text-white/60" />
                        <span className="text-xs text-white/60">{vendorArea}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">This Month</p>
                    <p className="text-white font-bold text-sm">{recentJobs.length} Jobs</p>
                  </div>
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">Earnings</p>
                    <p className="text-white font-bold text-sm">₹{(totalEarnings / 1000).toFixed(1)}K</p>
                  </div>
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">Rating</p>
                    <p className="text-white font-bold text-sm">{avgRating.toFixed(1)} ⭐</p>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Earnings Card */}
        <motion.div variants={fadeUp}>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-foreground">Monthly Earnings</p>
                <Badge className="bg-emerald-500/10 text-emerald-600 text-[10px] px-1.5 h-5 border-0">
                  <TrendingUp className="size-3 mr-1" />
                  +23%
                </Badge>
              </div>
              <div className="flex items-end gap-2 mb-3">
                <span className="text-2xl font-bold text-foreground">₹{monthlyEarnings.toLocaleString()}</span>
                <span className="text-sm text-muted-foreground mb-0.5">of ₹25,000 target</span>
              </div>
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (monthlyEarnings / 25000) * 100)}%` }}
                  transition={{ duration: 1, delay: 0.5, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                />
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5">{Math.max(0, Math.ceil((25000 - monthlyEarnings) / 2000))} more jobs to reach your target</p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Quick Actions */}
        <motion.div variants={fadeUp}>
          <h2 className="text-sm font-semibold text-foreground mb-3">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-3">
            {quickActions.map((action) => (
              <Card
                key={action.label}
                className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-all active:scale-[0.98] relative overflow-hidden"
                onClick={() => {
                  if (action.label === 'New Requests') setCurrentView('MESSAGES');
                  else if (action.label === 'My Earnings') setCurrentView('RENT');
                  else if (action.label === 'Availability') setAvailOpen(true);
                  else if (action.label === 'My Profile') setCurrentView('SETTINGS');
                }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className={`size-10 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center`}>
                      <action.icon className="size-5 text-white" />
                    </div>
                    {action.badge && (
                      <Badge className="bg-red-500 text-white text-[9px] px-1.5 h-5 border-0">
                        {action.badge}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-foreground">{action.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{action.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </motion.div>

        {/* Recent Jobs */}
        <motion.div variants={fadeUp}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">Recent Jobs</h2>
            <button className="text-xs text-brand-teal font-medium min-h-[44px] flex items-center">
              View All <ChevronRight className="size-3 ml-0.5" />
            </button>
          </div>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-0 divide-y divide-border">
              {recentJobs.map((job) => {
                const JobIcon = statusIcon(job.status);
                return (
                  <div key={job.id} className="flex items-center gap-3 px-4 py-3">
                    <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${
                      job.status === 'completed' ? 'bg-emerald-500/10' :
                      job.status === 'in_progress' ? 'bg-amber-500/10' :
                      'bg-muted'
                    }`}>
                      <JobIcon className={`size-5 ${
                        job.status === 'completed' ? 'text-emerald-500' : 'text-amber-500'
                      }`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-medium text-foreground truncate">{job.name}</p>
                        <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 h-4 shrink-0 ${statusStyle(job.status)}`}>
                          {statusLabel(job.status)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{job.pgName}</span>
                        <span className="text-muted-foreground/40">·</span>
                        <span className="text-xs text-muted-foreground">{job.date}</span>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-foreground shrink-0">₹{job.amount}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      <div className="h-4" />

      {/* Availability Dialog */}
      <Dialog open={availOpen} onOpenChange={setAvailOpen}>
        <DialogContent className="max-w-sm mx-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Availability</DialogTitle>
            <DialogDescription>Control your service availability</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-medium text-foreground">Available for new jobs</p>
              <p className="text-xs text-muted-foreground">
                {isAvailable ? 'You will receive new job requests' : 'New requests will be paused'}
              </p>
            </div>
            <Switch
              checked={isAvailable}
              onCheckedChange={(v) => {
                setIsAvailable(v);
                try { localStorage.setItem('stayeg_vendor_availability', String(v)); } catch { /* ignore */ }
                showToast(v ? 'You are now available for jobs' : 'Availability paused');
              }}
            />
          </div>
          <DialogFooter>
            <Button onClick={() => setAvailOpen(false)} className="w-full rounded-xl h-11" variant="outline">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
