'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Home, IndianRupee, MessageSquare, AlertTriangle,
  ChevronRight, Phone, Star, MapPin, Calendar, CreditCard, Clock, Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
};
const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

// Fallback notices when API has none
const FALLBACK_NOTICES = [
  { title: 'Water Supply Maintenance', desc: 'Water supply will be interrupted on 2nd Jan from 9AM-12PM for tank cleaning.', time: '1 hour ago', urgent: true },
  { title: 'New Year Celebration', desc: 'PG is organizing a New Year party on 31st Dec in the common hall. All are welcome!', time: '1 day ago', urgent: false },
];

export default function TenantHomeScreen() {
  const { currentUser, setCurrentView, showToast } = useAppStore();

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const firstName = currentUser?.name?.split(' ')[0] || 'Tenant';

  // Fetch PGs to show tenant's PG info
  const { data: pgs, isLoading: pgLoading } = useQuery({
    queryKey: ['pgs-tenant'],
    queryFn: async () => {
      const res = await fetch('/api/pgs?city=Bangalore');
      if (!res.ok) throw new Error('Failed to fetch PGs');
      const json = await res.json();
      if (json.success && json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data;
      }
      return null;
    },
  });

  // Fetch complaints for notices
  const { data: complaints } = useQuery({
    queryKey: ['complaints-tenant', currentUser?.id],
    queryFn: async () => {
      if (!currentUser?.id) return null;
      const res = await fetch(`/api/complaints?userId=${encodeURIComponent(currentUser.id)}`);
      if (!res.ok) throw new Error('Failed to fetch complaints');
      const json = await res.json();
      if (json.success && json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data;
      }
      return null;
    },
  });

  // Pick the first PG for display (tenant's PG)
  const pg = pgs?.[0];

  // Build notices from complaints or use fallback
  const notices = useMemo(() => {
    if (complaints && Array.isArray(complaints) && complaints.length > 0) {
      return complaints.slice(0, 4).map((c: Record<string, unknown>) => ({
        title: (c.title as string) || 'Notice',
        desc: (c.description as string) || '',
        time: c.created_at ? new Date(c.created_at as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Recently',
        urgent: (c.priority as string) === 'URGENT' || (c.priority as string) === 'HIGH',
      }));
    }
    return FALLBACK_NOTICES;
  }, [complaints]);

  // PG info for display
  const pgName = pg?.name || 'StayEg PG';
  const pgAddress = pg?.address || 'Koramangala 4th Block, Bangalore';
  const pgPrice = pg?.price || 12000;
  const pgRating = pg?.rating || 4.5;
  const pgOwner = (pg as Record<string, unknown>)?.owner as Record<string, unknown> | undefined;
  const ownerName: string = typeof pgOwner?.name === 'string' ? pgOwner.name : 'PG Owner';
  const ownerInitial = ownerName.charAt(0).toUpperCase();

  const quickActions = [
    { label: 'Pay Rent', desc: `₹${pgPrice.toLocaleString()} due`, icon: IndianRupee, color: 'from-amber-500 to-orange-500', badge: 'Due' },
    { label: 'My Room', desc: pg ? `Room ${pg.rooms?.[0]?.name || 'A101'}` : 'Room A101', icon: Home, color: 'from-brand-deep to-brand-teal', badge: null },
    { label: 'Complaints', desc: 'Report an issue', icon: AlertTriangle, color: 'from-red-500 to-rose-500', badge: complaints?.length ? String(complaints.length) : null },
    { label: 'Messages', desc: 'Chat with owner', icon: MessageSquare, color: 'from-emerald-500 to-teal-500', badge: '2' },
  ];

  const isLoading = pgLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-6 text-brand-teal animate-spin" />
        <span className="ml-2 text-sm text-muted-foreground">Loading your home...</span>
      </div>
    );
  }

  return (
    <div className="px-4 py-4 space-y-5">
      <motion.div variants={stagger} initial="initial" animate="animate">
        {/* Greeting */}
        <motion.div variants={fadeUp} className="mb-5">
          <h1 className="text-xl font-bold text-foreground">
            {greeting}, {firstName} 🌟
          </h1>
          <p className="text-sm text-muted-foreground">Welcome to your PG home</p>
        </motion.div>

        {/* My PG Card - Hero */}
        <motion.div variants={fadeUp}>
          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="bg-gradient-to-br from-brand-deep to-brand-teal p-5 relative overflow-hidden">
              {/* Decorative circles */}
              <div className="absolute -top-8 -right-8 size-24 rounded-full bg-white/5" />
              <div className="absolute -bottom-10 -left-10 size-32 rounded-full bg-white/5" />

              <div className="relative z-10">
                <div className="flex items-center gap-2 mb-3">
                  <div className="size-10 rounded-xl bg-white/10 flex items-center justify-center">
                    <Home className="size-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{pgName}</h3>
                    <div className="flex items-center gap-1">
                      <MapPin className="size-3 text-white/70" />
                      <span className="text-xs text-white/70">{pgAddress}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mt-4">
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">Room</p>
                    <p className="text-white font-bold text-sm">{pg?.rooms?.[0]?.name || 'A101'}</p>
                  </div>
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">Rent</p>
                    <p className="text-white font-bold text-sm">₹{(pgPrice / 1000).toFixed(0)}K</p>
                  </div>
                  <div className="bg-white/10 rounded-xl p-3 text-center backdrop-blur-sm">
                    <p className="text-white/60 text-[10px]">Rating</p>
                    <p className="text-white font-bold text-sm">{pgRating} ⭐</p>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Rent Status Card */}
        <motion.div variants={fadeUp}>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                    <IndianRupee className="size-5 text-amber-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Rent Due</p>
                    <p className="text-xs text-muted-foreground">{new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-foreground">₹{pgPrice.toLocaleString()}</p>
                  <Badge className="bg-amber-500/10 text-amber-600 text-[10px] px-1.5 h-5 border-0">
                    Due soon
                  </Badge>
                </div>
              </div>
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden mb-3">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: '85%' }}
                  transition={{ duration: 1, delay: 0.5, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full"
                />
              </div>
              <button
                onClick={() => setCurrentView('RENT')}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm font-semibold min-h-[44px] flex items-center justify-center gap-2"
              >
                <CreditCard className="size-4" />
                Pay Now
              </button>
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
                  if (action.label === 'Pay Rent') setCurrentView('RENT');
                  else if (action.label === 'My Room') setCurrentView('TENANT_DETAIL');
                  else if (action.label === 'Messages') setCurrentView('MESSAGES');
                  else if (action.label === 'Complaints') setCurrentView('COMPLAINTS');
                }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className={`size-10 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center`}>
                      <action.icon className="size-5 text-white" />
                    </div>
                    {action.badge && (
                      <Badge className={`text-[9px] px-1.5 h-5 border-0 ${
                        action.badge === 'Due' ? 'bg-amber-500/10 text-amber-600' : 'bg-brand-teal/10 text-brand-teal'
                      }`}>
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

        {/* Important Notices */}
        <motion.div variants={fadeUp}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">Notices</h2>
            <button className="text-xs text-brand-teal font-medium min-h-[44px] flex items-center">
              View All <ChevronRight className="size-3 ml-0.5" />
            </button>
          </div>
          <div className="space-y-2">
            {notices.map((notice, i) => (
              <Card key={i} className="border-0 shadow-sm">
                <CardContent className="p-3.5">
                  <div className="flex items-start gap-3">
                    <div className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${
                      notice.urgent ? 'bg-red-500/10' : 'bg-brand-teal/10'
                    }`}>
                      <AlertTriangle className={`size-4 ${notice.urgent ? 'text-red-500' : 'text-brand-teal'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-medium text-foreground truncate">{notice.title}</p>
                        {notice.urgent && (
                          <Badge className="bg-red-500/10 text-red-500 text-[9px] px-1.5 h-4 border-0 shrink-0">Urgent</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">{notice.desc}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{notice.time}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </motion.div>

        {/* Contact Owner */}
        <motion.div variants={fadeUp}>
          <Card className="border-0 shadow-sm bg-gradient-to-br from-brand-teal/5 to-brand-deep/5">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="size-12 rounded-full bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center">
                  <span className="text-white font-bold text-lg">{ownerInitial}</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-foreground">{ownerName}</p>
                  <p className="text-xs text-muted-foreground">PG Owner</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentView('MESSAGES')}
                    className="size-10 rounded-xl bg-brand-teal/10 flex items-center justify-center hover:bg-brand-teal/20 transition-colors"
                  >
                    <MessageSquare className="size-4 text-brand-teal" />
                  </button>
                  <button
                    onClick={() => showToast('Call will open here')}
                    className="size-10 rounded-xl bg-emerald-500/10 flex items-center justify-center hover:bg-emerald-500/20 transition-colors"
                  >
                    <Phone className="size-4 text-emerald-500" />
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      <div className="h-4" />
    </div>
  );
}
