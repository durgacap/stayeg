'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Users, TrendingUp, IndianRupee, AlertTriangle,
  Send, MessageSquare, UserPlus, Sparkles,
  ChevronRight, Phone, Loader2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';
import { getDemoAnalytics, getDemoComplaints } from '@/lib/demo-data';

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
};
const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

export default function DashboardScreen() {
  const { currentUser, setCurrentView, showToast } = useAppStore();
  const ownerId = currentUser?.id || 'owner-1';

  // Fetch analytics from API
  const { data: analyticsData } = useQuery({
    queryKey: ['analytics', ownerId],
    queryFn: async () => {
      const res = await fetch(`/api/analytics?ownerId=${encodeURIComponent(ownerId)}`);
      if (!res.ok) throw new Error('Failed to fetch analytics');
      const json = await res.json();
      return json.data;
    },
  });

  // Fetch complaints from API
  const { data: complaintsData } = useQuery({
    queryKey: ['complaints', ownerId],
    queryFn: async () => {
      const res = await fetch(`/api/complaints?userId=${encodeURIComponent(ownerId)}`);
      if (!res.ok) throw new Error('Failed to fetch complaints');
      const json = await res.json();
      return json.data;
    },
  });

  // Use API data or fall back to demo
  const analytics = useMemo(() => analyticsData || getDemoAnalytics(ownerId), [analyticsData, ownerId]);
  const complaints = useMemo(() => complaintsData || getDemoComplaints(), [complaintsData]);
  const openComplaints = complaints.filter((c: any) => c.status !== 'RESOLVED' && c.status !== 'CLOSED').length;

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const firstName = currentUser?.name?.split(' ')[0] || 'Owner';

  const stats = [
    { label: 'Tenants', value: String(analytics.totalTenants || 0), icon: Users, color: 'bg-brand-teal/10 text-brand-teal' },
    { label: 'Occupancy', value: `${analytics.occupancyRate || 0}%`, icon: TrendingUp, color: 'bg-emerald-500/10 text-emerald-600' },
    { label: 'Revenue', value: `₹${((analytics.monthlyRevenue || 0) / 100000).toFixed(1)}L`, icon: IndianRupee, color: 'bg-amber-500/10 text-amber-600' },
    { label: 'Issues', value: String(openComplaints), icon: AlertTriangle, color: 'bg-red-500/10 text-red-500' },
  ];

  const quickActions = [
    { label: 'Send Reminder', desc: 'Rent, maintenance, rules', icon: Send, view: 'REMINDERS' as const, color: 'from-emerald-500 to-teal-600', badge: null },
    { label: 'New Message', desc: 'WhatsApp or in-app', icon: MessageSquare, view: 'NEW_MESSAGE' as const, color: 'from-brand-deep to-brand-teal', badge: null },
    { label: 'AI Assistant', desc: 'Draft messages, get tips', icon: Sparkles, view: 'AI_CHAT' as const, color: 'from-violet-500 to-purple-600', badge: 'New' },
    { label: 'Add Tenant', desc: 'Register new tenant', icon: UserPlus, view: 'TENANTS' as const, color: 'from-amber-500 to-orange-500', badge: null },
  ];

  // Build recent activity from complaints and payments
  const recentActivity = useMemo(() => {
    const items: { text: string; time: string; type: 'payment' | 'complaint' | 'message' | 'booking' }[] = [];
    
    // Add recent complaints
    complaints.slice(0, 3).forEach((c: any) => {
      const date = c.created_at ? new Date(c.created_at) : new Date();
      const timeStr = getRelativeTime(date);
      items.push({
        text: `${c.user?.name || 'Tenant'}: ${c.title}`,
        time: timeStr,
        type: 'complaint',
      });
    });

    // Add a booking placeholder if no complaints
    if (items.length === 0) {
      items.push(
        { text: 'Vikram paid ₹12,000 rent', time: '2 hrs ago', type: 'payment' },
        { text: 'Rent reminder sent to 8 tenants', time: '4 hrs ago', type: 'message' },
        { text: 'WiFi complaint from Room A101', time: '5 hrs ago', type: 'complaint' },
        { text: 'Ananya checked into Room C101', time: '1 day ago', type: 'booking' },
      );
    }

    return items.slice(0, 4);
  }, [complaints]);

  function getRelativeTime(date: Date): string {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  const isLoading = !analyticsData && !complaintsData;

  return (
    <div className="px-4 py-4 space-y-5">
      <motion.div variants={stagger} initial="initial" animate="animate">
        {/* Greeting */}
        <motion.div variants={fadeUp} className="mb-5">
          <h1 className="text-xl font-bold text-foreground">
            {greeting}, {firstName} 👋
          </h1>
          <p className="text-sm text-muted-foreground">Your PG at a glance</p>
        </motion.div>

        {/* Loading state */}
        {isLoading && (
          <motion.div variants={fadeUp} className="flex items-center justify-center py-12">
            <Loader2 className="size-6 text-brand-teal animate-spin" />
            <span className="ml-2 text-sm text-muted-foreground">Loading data...</span>
          </motion.div>
        )}

        {!isLoading && (
          <>
            {/* Stats Grid */}
            <motion.div variants={fadeUp} className="grid grid-cols-4 gap-2">
              {stats.map((stat) => (
                <Card key={stat.label} className="border-0 shadow-sm bg-card">
                  <CardContent className="p-3 text-center">
                    <div className={`size-9 rounded-xl ${stat.color} flex items-center justify-center mx-auto mb-1.5`}>
                      <stat.icon className="size-4" />
                    </div>
                    <p className="text-base font-bold text-foreground">{stat.value}</p>
                    <p className="text-[10px] text-muted-foreground">{stat.label}</p>
                  </CardContent>
                </Card>
              ))}
            </motion.div>

            {/* Quick Actions */}
            <motion.div variants={fadeUp}>
              <h2 className="text-sm font-semibold text-foreground mb-3">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-3">
                {quickActions.map((action) => (
                  <Card
                    key={action.label}
                    className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-all active:scale-[0.98] relative overflow-hidden"
                    onClick={() => setCurrentView(action.view)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className={`size-10 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center`}>
                          <action.icon className="size-5 text-white" />
                        </div>
                        {action.badge && (
                          <Badge className="bg-violet-500/10 text-violet-600 text-[9px] px-1.5 h-5">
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

            {/* Messaging Summary Card */}
            <motion.div variants={fadeUp}>
              <Card className="border-0 shadow-sm bg-gradient-to-br from-brand-teal/5 to-brand-deep/5">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-foreground">Messaging Overview</h3>
                    <button
                      onClick={() => setCurrentView('MESSAGES')}
                      className="text-xs text-brand-teal font-medium min-h-[44px] flex items-center"
                    >
                      View All <ChevronRight className="size-3 ml-0.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      onClick={() => setCurrentView('REMINDERS')}
                      className="text-center p-3 rounded-xl bg-background hover:bg-card transition-colors"
                    >
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Phone className="size-3.5 text-green-600" />
                        <span className="text-lg font-bold text-foreground">{analytics.totalTenants || 0}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Tenants</p>
                    </button>
                    <button
                      onClick={() => setCurrentView('MESSAGES')}
                      className="text-center p-3 rounded-xl bg-background hover:bg-card transition-colors"
                    >
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <MessageSquare className="size-3.5 text-brand-teal" />
                        <span className="text-lg font-bold text-foreground">{openComplaints}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Open Issues</p>
                    </button>
                    <button
                      onClick={() => setCurrentView('RENT')}
                      className="text-center p-3 rounded-xl bg-background hover:bg-card transition-colors"
                    >
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <IndianRupee className="size-3.5 text-amber-500" />
                        <span className="text-lg font-bold text-foreground">{analytics.pendingPayments > 0 ? '!' : '✓'}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Payments</p>
                    </button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Recent Activity */}
            <motion.div variants={fadeUp}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-foreground">Recent Activity</h2>
                <button onClick={() => setCurrentView('COMPLAINTS')} className="text-xs text-brand-teal font-medium min-h-[44px] flex items-center">
                  View All <ChevronRight className="size-3 ml-1" />
                </button>
              </div>
              <Card className="border-0 shadow-sm">
                <CardContent className="p-0 divide-y divide-border">
                  {recentActivity.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3">
                      <div className={`size-8 rounded-full flex items-center justify-center ${
                        item.type === 'payment' ? 'bg-emerald-500/10' :
                        item.type === 'complaint' ? 'bg-red-500/10' :
                        item.type === 'message' ? 'bg-brand-teal/10' :
                        'bg-amber-500/10'
                      }`}>
                        {item.type === 'payment' && <IndianRupee className="size-4 text-emerald-500" />}
                        {item.type === 'complaint' && <AlertTriangle className="size-4 text-red-500" />}
                        {item.type === 'message' && <MessageSquare className="size-4 text-brand-teal" />}
                        {item.type === 'booking' && <Users className="size-4 text-amber-500" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground truncate">{item.text}</p>
                        <p className="text-xs text-muted-foreground">{item.time}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </motion.div>
          </>
        )}
      </motion.div>

      {/* Bottom padding for nav */}
      <div className="h-4" />
    </div>
  );
}
