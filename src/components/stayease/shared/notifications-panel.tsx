'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, CheckCheck, IndianRupee, CalendarCheck, AlertTriangle,
  AlertCircle, Sparkles, BellOff, ArrowLeft, Megaphone, Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppStore } from '@/store/use-app-store';
import { useNotificationStore } from '@/store/use-notification-store';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  actionUrl?: string;
}

const TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string; label: string }> = {
  RENT_DUE: { icon: IndianRupee, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-900/20', label: 'Rent' },
  PAYMENT_REMINDER: { icon: IndianRupee, color: 'text-brand-sage', bg: 'bg-brand-sage/10', label: 'Payments' },
  BOOKING_UPDATE: { icon: CalendarCheck, color: 'text-brand-teal', bg: 'bg-brand-teal/10', label: 'Bookings' },
  COMPLAINT_UPDATE: { icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-900/20', label: 'Complaints' },
  WELCOME: { icon: Sparkles, color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-900/20', label: 'System' },
  SYSTEM: { icon: AlertCircle, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20', label: 'System' },
  GENERAL: { icon: AlertCircle, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20', label: 'General' },
  MASS_MESSAGE: { icon: Megaphone, color: 'text-brand-teal', bg: 'bg-brand-teal/10', label: 'Broadcast' },
  MAINTENANCE: { icon: Wrench, color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-900/20', label: 'Maintenance' },
};

const FILTERS = [
  { id: 'all', label: 'All', icon: Bell },
  { id: 'PAYMENT', label: 'Payments', icon: IndianRupee },
  { id: 'BOOKING', label: 'Bookings', icon: CalendarCheck },
  { id: 'COMPLAINT', label: 'Complaints', icon: AlertTriangle },
  { id: 'SYSTEM', label: 'System', icon: AlertCircle },
] as const;

type FilterType = (typeof FILTERS)[number]['id'];

const FILTER_TYPE_MAP: Record<FilterType, string[]> = {
  all: [],
  PAYMENT: ['RENT_DUE', 'PAYMENT_REMINDER', 'PAYMENT'],
  BOOKING: ['BOOKING_UPDATE', 'BOOKING'],
  COMPLAINT: ['COMPLAINT_UPDATE', 'COMPLAINT', 'MAINTENANCE'],
  SYSTEM: ['SYSTEM', 'WELCOME', 'VERIFICATION', 'GENERAL', 'MASS_MESSAGE'],
};

function matchesFilter(type: string, filter: FilterType): boolean {
  if (filter === 'all') return true;
  return FILTER_TYPE_MAP[filter].some((prefix) => type.startsWith(prefix) || type === prefix);
}

function groupByDate(items: Notification[]): Record<string, Notification[]> {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const weekAgo = new Date(today.getTime() - 7 * 86400000);

  const groups: Record<string, Notification[]> = {
    Today: [],
    Yesterday: [],
    'This Week': [],
    Older: [],
  };

  items.forEach((item) => {
    const date = new Date(item.createdAt);
    if (date >= today) {
      groups['Today'].push(item);
    } else if (date >= yesterday) {
      groups['Yesterday'].push(item);
    } else if (date >= weekAgo) {
      groups['This Week'].push(item);
    } else {
      groups['Older'].push(item);
    }
  });

  return Object.fromEntries(Object.entries(groups).filter(([, v]) => v.length > 0));
}

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function NotificationsPanel() {
  const { currentUser, goBack, showToast } = useAppStore();
  const { setNotifications } = useNotificationStore();
  const [notifications, setLocalNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  useEffect(() => {
    const fetchNotifications = async () => {
      if (!currentUser?.id) {
        setLocalNotifications([]);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const userId = currentUser.id;
        const res = await fetch(`/api/notifications?userId=${userId}`);
        if (res.ok) {
          const json = await res.json();
          const data = json && typeof json === 'object' && 'data' in json ? json.data : json;
          const notifs = data.notifications || [];
          setLocalNotifications(notifs);
          setNotifications(notifs);
        }
      } catch {
        // Silently fail — show empty state
      } finally {
        setIsLoading(false);
      }
    };
    fetchNotifications();
  }, [currentUser?.id, setNotifications]);

  const markAllAsRead = async () => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser?.id }),
      });
      const updated = notifications.map((n) => ({ ...n, read: true }));
      setLocalNotifications(updated);
      setNotifications(updated);
      showToast('All notifications marked as read');
    } catch {
      // Silently fail
    }
  };

  const markAsRead = async (notifId: string) => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser?.id, notificationIds: [notifId] }),
      });
      const updated = notifications.map((n) => (n.id === notifId ? { ...n, read: true } : n));
      setLocalNotifications(updated);
      setNotifications(updated);
    } catch {
      // Silently fail
    }
  };

  const filteredNotifications = notifications.filter((n) => matchesFilter(n.type, activeFilter));

  const grouped = groupByDate(filteredNotifications);
  const unreadCount = filteredNotifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-muted/50">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <Button variant="ghost" onClick={goBack} className="gap-2 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="size-4" />
              </Button>
              <div className="size-10 bg-brand-teal/15 rounded-xl flex items-center justify-center">
                <Bell className="size-5 text-brand-teal" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-foreground">Notifications</h1>
                <p className="text-xs text-muted-foreground">
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up!'}
                </p>
              </div>
            </div>
            {unreadCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={markAllAsRead}
                className="gap-1.5 text-xs border-brand-teal/25 text-brand-teal hover:bg-brand-teal/10 rounded-lg h-8"
              >
                <CheckCheck className="size-3.5" />
                Mark all read
              </Button>
            )}
          </div>

          {/* Filters */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {FILTERS.map((f) => {
              const count = notifications.filter((n) => matchesFilter(n.type, f.id)).length;
              return (
                <button
                  key={f.id}
                  onClick={() => setActiveFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    activeFilter === f.id
                      ? 'bg-brand-teal/10 text-brand-teal ring-1 ring-brand-teal/20'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  <f.icon className="size-3.5" />
                  {f.label}
                  {count > 0 && (
                    <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 min-w-[16px]">
                      {count}
                    </Badge>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : filteredNotifications.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16"
          >
            <div className="size-16 bg-muted rounded-2xl flex items-center justify-center mx-auto mb-4">
              <BellOff className="size-7 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">No notifications</h3>
            <p className="text-sm text-muted-foreground">
              {activeFilter !== 'all'
                ? `No ${activeFilter.toLowerCase()} notifications found`
                : 'You\'re all caught up! We\'ll notify you about important updates.'}
            </p>
          </motion.div>
        ) : (
          Object.entries(grouped).map(([groupLabel, items]) => (
            <div key={groupLabel} className="mb-6">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                {groupLabel}
              </h3>
              <div className="space-y-2">
                <AnimatePresence>
                  {items.map((notif, idx) => {
                    const config = TYPE_CONFIG[notif.type] || TYPE_CONFIG.GENERAL;
                    const Icon = config.icon;
                    return (
                      <motion.div
                        key={notif.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ delay: idx * 0.03 }}
                      >
                        <Card
                          className={`border-0 shadow-sm rounded-xl cursor-pointer hover:shadow-md transition-all ${
                            !notif.read ? 'border-l-2 border-l-brand-teal bg-brand-teal/[0.02]' : ''
                          }`}
                          onClick={() => !notif.read && markAsRead(notif.id)}
                        >
                          <CardContent className="p-4">
                            <div className="flex gap-3">
                              <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${config.bg}`}>
                                <Icon className={`size-5 ${config.color}`} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className={`text-sm ${!notif.read ? 'font-semibold text-foreground' : 'font-medium text-foreground'}`}>
                                      {notif.title}
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed line-clamp-2">
                                      {notif.message}
                                    </p>
                                  </div>
                                  {!notif.read && (
                                    <span className="size-2 rounded-full bg-brand-teal shrink-0 mt-1.5" />
                                  )}
                                </div>
                                <div className="flex items-center gap-2 mt-2">
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-normal">
                                    {config.label}
                                  </Badge>
                                  <span className="text-[10px] text-muted-foreground/60">
                                    {groupLabel === 'Today' || groupLabel === 'Yesterday'
                                      ? formatTime(notif.createdAt)
                                      : formatDate(notif.createdAt)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
