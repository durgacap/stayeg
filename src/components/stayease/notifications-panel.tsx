'use client';

/**
 * NotificationsPanel — the bell in the top header (owner + tenant + admin).
 *
 * v2: REAL notifications only. Every item comes from the server ledger
 * (`/api/notifications`, backed by activity_log USER_NOTIFICATION rows) —
 * the old hardcoded demo notifications (fake tenants, fake payments) are
 * gone. Clicking a notification marks it read AND navigates to the right
 * screen, so the bell is an action inbox, not a decoration.
 *
 * v3 (admin OS): pass `onAdminNavigate` when mounted inside the Admin
 * Dashboard. Then clicks route to the matching ADMIN module instead of
 * switching app views (which do nothing for ADMIN) and the "View all"
 * footer (an owner/tenant-only screen) is hidden.
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  IndianRupee,
  CalendarX2,
  MessageSquare,
  Megaphone,
  Info,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover';
import { authFetch } from '@/lib/api-client';
import { useAppStore } from '@/store/use-app-store';

interface ServerNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  data: { kind?: string; [key: string]: unknown };
  created_at: string;
}

interface Notification {
  id: string;
  icon: LucideIcon;
  iconColor: string;
  title: string;
  description: string;
  time: string;
  read: boolean;
  kind: string;
}

function formatTimeAgo(dateStr: string): string {
  if (!dateStr) return 'Just now';
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);

  if (diffSecs < 60) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffWeeks < 5) return `${diffWeeks}w ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Icon + color per notification kind — real kinds emitted by StayEg APIs. */
function kindConfig(kind: string, type: string): { icon: LucideIcon; iconColor: string } {
  if (kind.startsWith('tenant-approval-needed')) return { icon: UserCheck, iconColor: 'text-amber-500' };
  if (kind.startsWith('tenant-joined')) return { icon: UserCheck, iconColor: 'text-brand-teal' };
  if (kind.startsWith('complaint')) return { icon: AlertTriangle, iconColor: 'text-red-500' };
  if (kind.startsWith('rent-received')) return { icon: IndianRupee, iconColor: 'text-emerald-500' };
  if (kind.startsWith('rent-reminder')) return { icon: IndianRupee, iconColor: 'text-amber-500' };
  if (kind.startsWith('onboarding-approved')) return { icon: CheckCircle2, iconColor: 'text-emerald-500' };
  if (kind.startsWith('onboarding-rejected')) return { icon: CalendarX2, iconColor: 'text-amber-500' };
  if (kind.startsWith('onboarding-removed')) return { icon: CalendarX2, iconColor: 'text-muted-foreground' };
  if (kind.startsWith('pg-announcement')) return { icon: Megaphone, iconColor: 'text-brand-teal' };
  if (kind === 'chat') return { icon: MessageSquare, iconColor: 'text-brand-teal' };
  if (type === 'SUCCESS') return { icon: CheckCircle2, iconColor: 'text-emerald-500' };
  if (type === 'WARNING') return { icon: AlertTriangle, iconColor: 'text-amber-500' };
  return { icon: Info, iconColor: 'text-brand-teal' };
}

/** Where should this notification take the user? Role-aware. */
function targetViewFor(kind: string, role: string): string | null {
  if (kind.startsWith('tenant-approval-needed') || kind.startsWith('tenant-joined')) return 'OWNER_TENANTS';
  if (kind.startsWith('complaint')) return role === 'OWNER' ? 'OWNER_COMPLAINTS' : 'COMPLAINTS';
  if (kind.startsWith('rent-received')) return 'OWNER_RENT';
  if (kind.startsWith('rent-reminder') || kind.startsWith('onboarding-')) return role === 'OWNER' ? null : 'TENANT_MY_STAY';
  if (kind === 'chat') return role === 'OWNER' ? 'OWNER_MESSAGES' : 'TENANT_MY_STAY';
  return null;
}

export default function NotificationsPanel({ onAdminNavigate }: { onAdminNavigate?: (section: string) => void } = {}) {
  const { currentRole, isLoggedIn, setCurrentView } = useAppStore();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isLoggedIn) return;

    setIsLoading(true);
    try {
      const res = await authFetch('/api/notifications');
      if (!res.ok) throw new Error('failed');
      const json = await res.json();
      const serverNotifs: ServerNotification[] = Array.isArray(json?.notifications) ? json.notifications : [];

      const mapped: Notification[] = serverNotifs.map((n) => {
        const cfg = kindConfig(String(n.data?.kind || ''), String(n.type || 'INFO'));
        return {
          id: n.id,
          icon: cfg.icon,
          iconColor: cfg.iconColor,
          title: n.title || 'StayEg update',
          description: n.message || '',
          time: formatTimeAgo(n.created_at),
          read: n.is_read === true,
          kind: String(n.data?.kind || ''),
        };
      });

      // Unread first, then newest first.
      mapped.sort((a, b) => {
        if (a.read !== b.read) return a.read ? 1 : -1;
        return 0;
      });

      setNotifications(mapped);
    } catch {
      // Keep whatever we had — never show fake placeholder data.
    } finally {
      setIsLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    fetchNotifications();
    // Poll so new events (tenant joined, complaint filed, rent paid) appear live.
    const interval = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Refresh when the popover opens so the list is always current.
  useEffect(() => {
    if (open) fetchNotifications();
  }, [open, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    authFetch('/api/notifications', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => null);
  };

  const handleMarkAsRead = (n: Notification) => {
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    authFetch('/api/notifications', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: n.id }),
    }).catch(() => null);

    // Admin OS: route inside the admin dashboard to the module that can act
    // on this notification (app views like OWNER_TENANTS do nothing for ADMIN).
    if (onAdminNavigate) {
      const kind = n.kind;
      const target = kind.includes('claim') ? 'claims'
        : (kind.includes('owner') || kind.includes('signup')) ? 'owner-approval'
        : (kind.includes('ticket') || kind.includes('complaint') || kind.includes('support')) ? 'hq'
        : (kind.includes('pg') || kind.includes('listing') || kind.includes('approval')) ? 'verification'
        : null;
      if (target) {
        setOpen(false);
        onAdminNavigate(target);
      }
      return;
    }

    // Navigate to the screen where the user can ACT on this notification.
    const target = targetViewFor(n.kind, currentRole || '');
    if (target) {
      setOpen(false);
      setCurrentView(target as Parameters<typeof setCurrentView>[0]);
    }
  };

  const openFullPanel = () => {
    setOpen(false);
    if (onAdminNavigate) return; // no full notifications screen inside the admin OS
    setCurrentView(currentRole === 'OWNER' ? 'OWNER_NOTIFICATIONS' : 'NOTIFICATIONS');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        >
          <Bell className="size-5 text-muted-foreground" />
          <AnimatePresence>
            {unreadCount > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                className="absolute -top-0.5 -right-0.5"
              >
                <Badge className="h-4 min-w-4 px-1 text-[10px] bg-red-500 border-red-500 text-white flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Badge>
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        className="w-80 sm:w-96 p-0 bg-card border-border rounded-xl shadow-lg overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-brand-teal" />
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <Badge
                variant="secondary"
                className="h-5 min-w-5 px-1.5 text-[10px] bg-brand-teal/10 text-brand-teal border-0"
              >
                {unreadCount} new
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-brand-teal hover:text-brand-teal/80 hover:bg-brand-teal/10 h-7 px-2"
              onClick={handleMarkAllRead}
            >
              Mark all as read
            </Button>
          )}
        </div>

        <Separator />

        {/* Notification list */}
        <ScrollArea className="max-h-80 sm:max-h-96">
          {isLoading && notifications.length === 0 ? (
            <div className="divide-y divide-border/50">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3">
                  <Skeleton className="size-8 rounded-lg shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-10 px-4"
            >
              <div className="size-10 rounded-full bg-muted flex items-center justify-center mb-3">
                <Bell className="size-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground font-medium">No notifications yet</p>
              <p className="text-xs text-muted-foreground/70 mt-1 text-center">
                {currentRole === 'OWNER'
                  ? 'When tenants join, complain or pay, it shows up here instantly.'
                  : 'Rent reminders, approvals and replies show up here.'}
              </p>
            </motion.div>
          ) : (
            <div className="divide-y divide-border/50">
              {notifications.map((notification) => {
                const Icon = notification.icon;
                return (
                  <motion.button
                    key={notification.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => handleMarkAsRead(notification)}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted cursor-pointer ${
                      !notification.read
                        ? 'border-l-2 border-brand-teal bg-brand-teal/[0.02]'
                        : 'border-l-2 border-transparent'
                    }`}
                  >
                    {/* Icon */}
                    <div
                      className={`mt-0.5 size-8 rounded-lg flex items-center justify-center shrink-0 ${
                        notification.read ? 'bg-muted' : 'bg-brand-teal/10'
                      }`}
                    >
                      <Icon
                        className={`size-4 ${
                          notification.read ? 'text-muted-foreground' : notification.iconColor
                        }`}
                      />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-sm leading-snug ${
                            notification.read
                              ? 'text-muted-foreground font-normal'
                              : 'text-foreground font-medium'
                          }`}
                        >
                          {notification.title}
                        </p>
                        {!notification.read && (
                          <span className="size-2 rounded-full bg-brand-teal shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {notification.description}
                      </p>
                      <p className="text-[11px] text-muted-foreground/70 mt-1">
                        {notification.time}
                      </p>
                    </div>
                    <ChevronRight className="size-3.5 text-muted-foreground/50 shrink-0 mt-1" aria-hidden="true" />
                  </motion.button>
                );
              })}
            </div>
          )}
        </ScrollArea>

        {!onAdminNavigate && (
          <>
            <Separator />

            {/* Footer */}
            <div className="px-4 py-2.5">
              <Button
                variant="ghost"
                className="w-full text-sm text-brand-teal hover:text-brand-teal/80 hover:bg-brand-teal/10 h-8"
                onClick={openFullPanel}
              >
                View all notifications
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
