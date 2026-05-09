'use client';

import { useState, useEffect } from 'react';
import { Bell, CheckCheck, IndianRupee, CalendarCheck, AlertTriangle, Sparkles, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAppStore } from '@/store/use-app-store';
import { useNotificationStore, type NotificationItem } from '@/store/use-notification-store';

const TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  RENT_DUE: { icon: IndianRupee, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-900/20' },
  PAYMENT_REMINDER: { icon: IndianRupee, color: 'text-brand-sage', bg: 'bg-brand-sage/10' },
  BOOKING_UPDATE: { icon: CalendarCheck, color: 'text-brand-teal', bg: 'bg-brand-teal/10' },
  COMPLAINT_UPDATE: { icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-900/20' },
  WELCOME: { icon: Sparkles, color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-900/20' },
  GENERAL: { icon: Info, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20' },
  MASS_MESSAGE: { icon: Info, color: 'text-brand-teal', bg: 'bg-brand-teal/10' },
  MAINTENANCE: { icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-900/20' },
};

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function NotificationBell() {
  const { isLoggedIn, currentUser, currentRole, setCurrentView } = useAppStore();
  const { unreadCount, setNotifications } = useNotificationStore();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setLocalNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch notifications
  useEffect(() => {
    if (!isLoggedIn || !currentUser?.id) return;

    const fetchNotifications = async () => {
      setIsLoading(true);
      try {
        const userId = currentUser.id;
        const res = await fetch(`/api/notifications?userId=${userId}`);
        if (res.ok) {
          const json = await res.json();
          const data = json && typeof json === 'object' && 'data' in json ? json.data : json;
          const notifs: NotificationItem[] = data.notifications || [];
          setLocalNotifications(notifs);
          setNotifications(notifs);
        }
      } catch {
        // Silently fail
      } finally {
        setIsLoading(false);
      }
    };

    fetchNotifications();

    // Poll every 30 seconds
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [isLoggedIn, currentUser?.id, setNotifications]);

  const markAllAsRead = async () => {
    if (!currentUser?.id) return;
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id }),
      });
      setLocalNotifications((prev) => {
        const updated = prev.map((n) => ({ ...n, read: true }));
        setNotifications(updated);
        return updated;
      });
    } catch {
      // Silently fail
    }
  };

  const openFullPanel = () => {
    setIsOpen(false);
    // Navigate to the correct notifications view based on role
    if (currentRole === 'OWNER') {
      setCurrentView('OWNER_NOTIFICATIONS');
    } else {
      setCurrentView('NOTIFICATIONS');
    }
  };

  if (!isLoggedIn) return null;

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="Notifications"
        >
          <Bell className="size-5 text-muted-foreground" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] rounded-full min-w-[18px] h-[18px] flex items-center justify-center font-bold">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:w-96 p-0">
        <SheetHeader className="px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Bell className="size-4 text-brand-teal" />
              Notifications
              {unreadCount > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">
                  {unreadCount} new
                </Badge>
              )}
            </SheetTitle>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={markAllAsRead}
                  className="text-xs text-brand-teal hover:text-brand-teal hover:bg-brand-teal/10 h-7 px-2"
                >
                  <CheckCheck className="size-3 mr-1" />
                  Mark all read
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={openFullPanel}
                className="text-xs text-brand-teal hover:text-brand-teal hover:bg-brand-teal/10 h-7 px-2"
              >
                View all
              </Button>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-64px)]">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex gap-3 animate-pulse">
                  <div className="size-9 bg-muted rounded-lg shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 bg-muted rounded w-3/4" />
                    <div className="h-3 bg-muted rounded w-full" />
                    <div className="h-2.5 bg-muted rounded w-16" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="size-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground font-medium">No notifications yet</p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                We&apos;ll notify you about important updates
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/50">
              {notifications.slice(0, 20).map((notif) => {
                const config = TYPE_CONFIG[notif.type] || TYPE_CONFIG.GENERAL;
                const Icon = config.icon;
                return (
                  <div
                    key={notif.id}
                    className={`flex gap-3 px-4 py-3 hover:bg-muted/50 transition-colors ${
                      !notif.read ? 'bg-brand-teal/5' : ''
                    }`}
                  >
                    <div className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${config.bg}`}>
                      <Icon className={`size-4 ${config.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-sm ${!notif.read ? 'font-semibold text-foreground' : 'font-medium text-foreground'}`}>
                          {notif.title}
                        </p>
                        {!notif.read && (
                          <span className="size-2 rounded-full bg-brand-teal shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {notif.message}
                      </p>
                      <p className="text-[10px] text-muted-foreground/60 mt-1">
                        {formatTimeAgo(notif.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
