'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, AlertCircle, Send, MessageCircle, IndianRupee,
  CalendarCheck, AlertTriangle, Sparkles, Info, Megaphone, Wrench,
  CheckCircle, Filter, Trash2, CheckCheck,
  Loader2, X, Eye, Building2, Users, Mail, Clock,
  ArrowLeft, Radio, RefreshCw,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter, DialogClose,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { BADGE } from '@/lib/constants';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

interface SentMessage {
  id: string;
  recipientName: string;
  recipientPhone: string;
  channel: string;
  title: string;
  message: string;
  status: string;
  pgName?: string;
  isBulk: boolean;
  recipientCount: number;
  createdAt: string;
}

interface TenantBasic {
  id: string;
  name: string;
  phone: string;
  pgId?: string;
  rentAmount?: number;
  status: string;
}

interface PGBasic {
  id: string;
  name: string;
  address?: string;
}

// ---------------------------------------------------------------------------
// Notification Type Config
// ---------------------------------------------------------------------------
const TYPE_CONFIG: Record<string, {
  icon: React.ElementType;
  color: string;
  bg: string;
  label: string;
}> = {
  RENT_DUE: { icon: IndianRupee, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20', label: 'Rent' },
  PAYMENT_REMINDER: { icon: IndianRupee, color: 'text-brand-sage', bg: 'bg-brand-sage/10', label: 'Payments' },
  BOOKING_UPDATE: { icon: CalendarCheck, color: 'text-brand-teal', bg: 'bg-brand-teal/10', label: 'Bookings' },
  COMPLAINT_UPDATE: { icon: AlertTriangle, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20', label: 'Complaints' },
  WELCOME: { icon: Sparkles, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-900/20', label: 'System' },
  GENERAL: { icon: Info, color: 'text-muted-foreground', bg: 'bg-muted', label: 'General' },
  MASS_MESSAGE: { icon: Megaphone, color: 'text-brand-teal', bg: 'bg-brand-teal/10', label: 'Broadcast' },
  MAINTENANCE: { icon: Wrench, color: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/20', label: 'Maintenance' },
};

const FILTER_PILLS = [
  { id: 'all', label: 'All' },
  { id: 'Payments', label: 'Payments' },
  { id: 'Bookings', label: 'Bookings' },
  { id: 'Complaints', label: 'Complaints' },
  { id: 'System', label: 'System' },
];

// ---------------------------------------------------------------------------
// Reminder Templates
// ---------------------------------------------------------------------------
const REMINDER_TEMPLATES = [
  {
    id: 'rent_due', label: 'Rent Due Reminder', icon: IndianRupee,
    title: 'Rent Due Reminder',
    getMessage: (name: string, pgName: string, amount: number) =>
      `Hi ${name}, this is a reminder that your rent of \u20B9${amount} for ${pgName} is due. Please pay at your earliest convenience. - StayEg`,
  },
  {
    id: 'maintenance', label: 'Maintenance Notice', icon: Wrench,
    title: 'Maintenance Notice',
    getMessage: (name: string) =>
      `Hi ${name}, please note that maintenance work is scheduled. We appreciate your cooperation during this period. - StayEg`,
  },
  {
    id: 'payment_received', label: 'Payment Received', icon: CheckCircle,
    title: 'Payment Received',
    getMessage: (name: string, amount: number) =>
      `Hi ${name}, we have received your payment of \u20B9${amount}. Thank you! - StayEg`,
  },
  {
    id: 'general', label: 'General Notice', icon: Bell,
    title: 'Notice from PG Management',
    getMessage: (name: string) =>
      `Hi ${name}, please check the important notice from PG management. - StayEg`,
  },
];

// ---------------------------------------------------------------------------
// Time ago helper
// ---------------------------------------------------------------------------
function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ---------------------------------------------------------------------------
// Confirmation dialog
// ---------------------------------------------------------------------------
function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  loading,
  confirmLabel = 'Confirm',
  variant = 'destructive',
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  loading: boolean;
  confirmLabel?: string;
  variant?: 'destructive' | 'primary';
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className={`size-5 ${variant === 'destructive' ? 'text-destructive' : 'text-brand-teal'}`} />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <DialogClose asChild>
            <Button variant="outline" className="rounded-lg" disabled={loading}>Cancel</Button>
          </DialogClose>
          <Button
            variant={variant === 'destructive' ? 'destructive' : 'default'}
            className={variant === 'primary' ? 'bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-lg' : 'rounded-lg'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? <Loader2 className="size-4 mr-2 animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export default function NotificationCenter() {
  const { currentUser, showToast } = useAppStore();
  const ownerId = currentUser?.id;

  // --- Data ---
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sentMessages, setSentMessages] = useState<SentMessage[]>([]);
  const [tenants, setTenants] = useState<TenantBasic[]>([]);
  const [pgs, setPgs] = useState<PGBasic[]>([]);

  // --- Loading ---
  const [loadingNotifs, setLoadingNotifs] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [sending, setSending] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [deletingNotif, setDeletingNotif] = useState<string | null>(null);
  const [initialErrors, setInitialErrors] = useState<string[]>([]);

  // --- Tab state ---
  const [activeTab, setActiveTab] = useState('notifications');
  const [notifFilter, setNotifFilter] = useState('all');
  const [historyFilter, setHistoryFilter] = useState('all');

  // --- Send Reminder state ---
  const [reminderPG, setReminderPG] = useState<string>('all');
  const [selectedTenants, setSelectedTenants] = useState<Set<string>>(new Set());
  const [reminderChannel, setReminderChannel] = useState<'whatsapp' | 'in_app' | 'both'>('both');
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'reminder' | 'mass'>('reminder');

  // --- Mass Message state ---
  const [massRecipient, setMassRecipient] = useState<'all' | 'by_pg'>('all');
  const [massPGId, setMassPGId] = useState('');
  const [massChannel, setMassChannel] = useState<'whatsapp' | 'in_app' | 'both'>('both');
  const [massTitle, setMassTitle] = useState('');
  const [massMessage, setMassMessage] = useState('');

  // --- Delete notification confirm ---
  const [deleteNotifOpen, setDeleteNotifOpen] = useState(false);
  const [notifToDelete, setNotifToDelete] = useState<Notification | null>(null);

  // =========================================================================
  // Data fetching
  // =========================================================================
  const fetchNotifications = useCallback(async () => {
    if (!ownerId) return;
    setLoadingNotifs(true);
    try {
      const res = await authFetch('/api/notifications');
      if (!res.ok) throw new Error();
      const json = await res.json();
      const rows = Array.isArray(json?.notifications) ? json.notifications : [];
      setNotifications(rows.map((n: { id: string; title?: string; message?: string; type?: string; is_read?: boolean; created_at: string }) => ({
        id: n.id,
        userId: ownerId,
        type: n.type || 'GENERAL',
        title: n.title || 'StayEg update',
        message: n.message || '',
        read: n.is_read === true,
        createdAt: n.created_at,
      })));
      setUnreadCount(json?.unread_count || 0);
    } catch {
      setInitialErrors(prev => [...prev, 'notifications']);
    } finally {
      setLoadingNotifs(false);
    }
  }, [ownerId]);

  const fetchSentHistory = useCallback(async () => {
    if (!ownerId) return;
    setLoadingHistory(true);
    try {
      const res = await authFetch(`/api/messages?senderId=${ownerId}`);
      if (!res.ok) throw new Error();
      const json = await res.json();
      setSentMessages(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setInitialErrors(prev => [...prev, 'history']);
    } finally {
      setLoadingHistory(false);
    }
  }, [ownerId]);

  const fetchTenants = useCallback(async () => {
    if (!ownerId) return;
    setLoadingTenants(true);
    try {
      const res = await authFetch(`/api/tenants?ownerId=${ownerId}&status=ACTIVE`);
      if (!res.ok) throw new Error();
      const json = await res.json();
      const data = Array.isArray(json) ? json : (json?.data || []);
      setTenants(Array.isArray(data) ? data : []);
    } catch {
      setInitialErrors(prev => [...prev, 'tenants']);
    } finally {
      setLoadingTenants(false);
    }
  }, [ownerId]);

  const fetchPGs = useCallback(async () => {
    if (!ownerId) return;
    try {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error();
      const json = await res.json();
      const data = Array.isArray(json) ? json : (json?.data?.pgs || json?.data || []);
      setPgs(Array.isArray(data) ? data : []);
    } catch {
      // silent
    }
  }, [ownerId]);

  useEffect(() => {
    fetchNotifications();
    fetchSentHistory();
    fetchTenants();
    fetchPGs();
  }, [fetchNotifications, fetchSentHistory, fetchTenants, fetchPGs]);

  // Show a single combined error toast for initial load failures
  const hasShownInitialErrors = useRef(false);
  useEffect(() => {
    if (initialErrors.length > 0 && !hasShownInitialErrors.current) {
      hasShownInitialErrors.current = true;
      const parts = initialErrors.map(e => {
        if (e === 'notifications') return 'notifications';
        if (e === 'history') return 'message history';
        if (e === 'tenants') return 'tenant list';
        return e;
      });
      showToast(`Failed to load: ${parts.join(', ')}`);
    }
  }, [initialErrors, showToast]);

  // =========================================================================
  // Derived data
  // =========================================================================
  const stats = useMemo(() => {
    const totalNotifs = notifications.length;
    const unread = unreadCount;
    const totalSent = sentMessages.length;
    const whatsappSent = sentMessages.filter((m) => m.channel === 'WHATSAPP').length;
    return { totalNotifs, unread, totalSent, whatsappSent };
  }, [notifications, unreadCount, sentMessages]);

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'all') return notifications;
    if (notifFilter === 'Payments') return notifications.filter((n) => n.type === 'RENT_DUE' || n.type === 'PAYMENT_REMINDER');
    if (notifFilter === 'Bookings') return notifications.filter((n) => n.type === 'BOOKING_UPDATE');
    if (notifFilter === 'Complaints') return notifications.filter((n) => n.type === 'COMPLAINT_UPDATE');
    if (notifFilter === 'System') return notifications.filter((n) => n.type === 'WELCOME' || n.type === 'GENERAL' || n.type === 'MASS_MESSAGE');
    return notifications;
  }, [notifications, notifFilter]);

  const filteredTenants = useMemo(() => {
    if (reminderPG === 'all') return tenants;
    return tenants.filter((t) => t.pgId === reminderPG);
  }, [tenants, reminderPG]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return sentMessages;
    if (historyFilter === 'WHATSAPP') return sentMessages.filter((m) => m.channel === 'WHATSAPP');
    if (historyFilter === 'IN_APP') return sentMessages.filter((m) => m.channel === 'IN_APP');
    return sentMessages;
  }, [sentMessages, historyFilter]);

  const getPGName = useCallback(
    (pgId?: string) => (pgId ? pgs.find((p) => p.id === pgId)?.name || 'Unknown PG' : 'Unassigned'),
    [pgs],
  );

  // =========================================================================
  // Handlers
  // =========================================================================
  const handleMarkRead = async (notifId: string) => {
    if (!ownerId) return;
    try {
      await authFetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notifId }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      showToast('Failed to mark as read');
    }
  };

  const handleMarkAllRead = async () => {
    if (!ownerId) return;
    setMarkingRead(true);
    try {
      await authFetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      showToast('All notifications marked as read');
    } catch {
      showToast('Failed to mark all as read');
    } finally {
      setMarkingRead(false);
    }
  };

  const handleDeleteNotif = async () => {
    if (!ownerId || !notifToDelete) return;
    setDeletingNotif(notifToDelete.id);
    try {
      await authFetch(`/api/notifications?id=${notifToDelete.id}`, { method: 'DELETE' });
      setNotifications((prev) => prev.filter((n) => n.id !== notifToDelete.id));
      if (!notifToDelete.read) setUnreadCount((prev) => Math.max(0, prev - 1));
      showToast('Notification deleted');
      setDeleteNotifOpen(false);
      setNotifToDelete(null);
    } catch {
      showToast('Failed to delete notification');
    } finally {
      setDeletingNotif(null);
    }
  };

  const toggleTenantSelection = (tenantId: string) => {
    setSelectedTenants((prev) => {
      const next = new Set(prev);
      if (next.has(tenantId)) next.delete(tenantId);
      else next.add(tenantId);
      return next;
    });
  };

  const toggleSelectAllTenants = () => {
    if (selectedTenants.size === filteredTenants.length) {
      setSelectedTenants(new Set());
    } else {
      setSelectedTenants(new Set(filteredTenants.map((t) => t.id)));
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    const template = REMINDER_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    setSelectedTemplate(templateId);
    setReminderTitle(template.title);
    if (selectedTenants.size === 1) {
      const tenant = tenants.find((t) => selectedTenants.has(t.id));
      if (tenant) {
        const pgName = tenant.pgId ? getPGName(tenant.pgId) : 'your PG';
        const amount = tenant.rentAmount || 0;
        const msg = (template as any).getMessage;
        if (typeof msg === 'function') {
          setReminderMessage(msg(tenant.name, templateId === 'rent_due' ? pgName : undefined, templateId === 'general' || templateId === 'maintenance' ? undefined : amount));
        }
      }
    } else {
      setReminderMessage((template as any).getMessage?.('[Tenant Name]') || '');
    }
  };

  const getPreviewMessages = (): { name: string; pgName: string; message: string }[] => {
    const selected = tenants.filter((t) => selectedTenants.has(t.id));
    return selected.map((t) => ({
      name: t.name,
      pgName: t.pgId ? getPGName(t.pgId) : 'Unassigned',
      message: reminderMessage
        .replace('[Tenant Name]', t.name)
        .replace(/\[PG Name\]/g, t.pgId ? getPGName(t.pgId) : 'your PG')
        .replace(/\[Amount\]/g, String(t.rentAmount || 0)),
    }));
  };

  const getMassRecipientCount = (): number => {
    if (massRecipient === 'all') return tenants.length;
    if (massRecipient === 'by_pg' && massPGId) return tenants.filter((t) => t.pgId === massPGId).length;
    return 0;
  };

  const handleSendConfirm = async () => {
    if (!ownerId) return;
    setSending(true);
    try {
      if (pendingAction === 'reminder') {
        if (selectedTenants.size === 0) { showToast('Select at least one tenant'); setSending(false); return; }
        const res = await authFetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            senderId: ownerId,
            recipientType: 'individual',
            recipientIds: Array.from(selectedTenants),
            message: reminderMessage,
            channel: reminderChannel,
            title: reminderTitle,
          }),
        });
        if (!res.ok) throw new Error();
        const json = await res.json();
        const count = json?.data?.sentCount || selectedTenants.size;
        showToast(`Reminder sent to ${count} tenant${count > 1 ? 's' : ''}!`);
        // Reset form
        setSelectedTenants(new Set());
        setReminderTitle('');
        setReminderMessage('');
        setSelectedTemplate(null);
        setShowPreview(false);
        fetchSentHistory();
      } else {
        if (!massMessage.trim()) { showToast('Enter a message'); setSending(false); return; }
        const body: Record<string, unknown> = {
          senderId: ownerId,
          recipientType: massRecipient === 'all' ? 'all' : 'by_pg',
          message: massMessage,
          channel: massChannel,
          title: massTitle,
        };
        if (massRecipient === 'by_pg') body.pgId = massPGId;
        const res = await authFetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error();
        const json = await res.json();
        const count = json?.data?.sentCount || getMassRecipientCount();
        showToast(`Mass message sent to ${count} tenant${count > 1 ? 's' : ''}!`);
        setMassTitle('');
        setMassMessage('');
        setMassPGId('');
        fetchSentHistory();
      }
      setSendConfirmOpen(false);
    } catch {
      showToast('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const openSendConfirm = (action: 'reminder' | 'mass') => {
    setPendingAction(action);
    setSendConfirmOpen(true);
  };

  // =========================================================================
  // Render
  // =========================================================================
  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-lg shrink-0"
          onClick={() => useAppStore.getState().goBack()}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Notification Center</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage notifications, send reminders &amp; messages
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="rounded-lg"
          onClick={() => { fetchNotifications(); fetchSentHistory(); fetchTenants(); }}
        >
          <RefreshCw className="size-4 mr-1.5" />
          Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Notifications', value: stats.totalNotifs, icon: Bell, color: 'bg-brand-teal/15', iconColor: 'text-brand-teal' },
          { label: 'Unread', value: stats.unread, icon: AlertCircle, color: 'bg-amber-100 dark:bg-amber-900/30', iconColor: 'text-amber-600 dark:text-amber-400' },
          { label: 'Messages Sent', value: stats.totalSent, icon: Send, color: 'bg-blue-100 dark:bg-blue-900/30', iconColor: 'text-blue-700 dark:text-blue-400' },
          { label: 'WhatsApp Sent', value: stats.whatsappSent, icon: MessageCircle, color: 'bg-green-100 dark:bg-green-900/30', iconColor: 'text-green-700 dark:text-green-400' },
        ].map((stat) => (
          <Card key={stat.label} className="rounded-xl border-gold/20 shadow-gold-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className={`size-10 rounded-lg ${stat.color} flex items-center justify-center shrink-0`}>
                  <stat.icon className={`size-5 ${stat.iconColor}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                  <p className="text-xs text-muted-foreground truncate">{stat.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full sm:w-auto flex-wrap h-auto gap-1 p-1">
          <TabsTrigger value="notifications" className="text-xs sm:text-sm">
            <Bell className="size-3.5 mr-1.5" />
            Notifications
            {stats.unread > 0 && (
              <Badge className="ml-1.5 bg-red-500 text-white text-[10px] px-1.5 py-0 h-4 min-w-4 rounded-full flex items-center justify-center">
                {stats.unread}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="reminder" className="text-xs sm:text-sm">
            <Send className="size-3.5 mr-1.5" />
            Send Reminder
          </TabsTrigger>
          <TabsTrigger value="mass" className="text-xs sm:text-sm">
            <Radio className="size-3.5 mr-1.5" />
            Mass Message
          </TabsTrigger>
          <TabsTrigger value="history" className="text-xs sm:text-sm">
            <Clock className="size-3.5 mr-1.5" />
            Sent History
          </TabsTrigger>
        </TabsList>

        {/* ============================================================= */}
        {/* TAB 1: Notifications */}
        {/* ============================================================= */}
        <TabsContent value="notifications" className="mt-4 space-y-4">
          {/* Filter Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="size-4 text-muted-foreground shrink-0" />
            {FILTER_PILLS.map((pill) => (
              <Button
                key={pill.id}
                variant={notifFilter === pill.id ? 'default' : 'outline'}
                size="sm"
                className={`rounded-full text-xs h-7 px-3 ${
                  notifFilter === pill.id
                    ? 'bg-brand-teal hover:bg-brand-teal/90 text-white'
                    : 'border-border'
                }`}
                onClick={() => setNotifFilter(pill.id)}
              >
                {pill.label}
              </Button>
            ))}

            {unreadCount > 0 && (
              <div className="flex-1" />
            )}
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-brand-teal hover:text-brand-teal/80 ml-auto"
                onClick={handleMarkAllRead}
                disabled={markingRead}
              >
                {markingRead ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <CheckCheck className="size-3.5 mr-1" />}
                Mark all as read
              </Button>
            )}
          </div>

          {/* Notification List */}
          {loadingNotifs ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Card key={i} className="rounded-xl">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-10 rounded-lg shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredNotifications.length === 0 ? (
            <Card className="border-dashed rounded-xl">
              <CardContent className="p-12 text-center">
                <div className="size-12 text-muted-foreground/30 flex items-center justify-center mx-auto mb-4">
                  <Bell className="size-12" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">No Notifications</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {notifFilter !== 'all' ? 'No notifications in this category' : "You're all caught up!"}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              <AnimatePresence>
                {filteredNotifications.map((notif, index) => {
                  const config = TYPE_CONFIG[notif.type] || TYPE_CONFIG.GENERAL;
                  const Icon = config.icon;
                  return (
                    <motion.div
                      key={notif.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -100 }}
                      transition={{ delay: index * 0.03 }}
                    >
                      <Card
                        className={`rounded-xl transition-all hover:shadow-md cursor-pointer ${
                          !notif.read ? 'border-brand-teal/30 bg-brand-teal/5 dark:bg-brand-teal/5' : 'border-border'
                        }`}
                        onClick={() => !notif.read && handleMarkRead(notif.id)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            {/* Type icon */}
                            <div className={`size-10 rounded-lg ${config.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                              <Icon className={`size-5 ${config.color}`} />
                            </div>
                            {/* Content */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className={`text-sm font-semibold ${!notif.read ? 'text-foreground' : 'text-muted-foreground'}`}>
                                  {notif.title}
                                </h3>
                                <Badge variant="outline" className={`${config.bg} ${config.color} border-0 text-[10px] px-2 py-0 h-5 rounded-full`}>
                                  {config.label}
                                </Badge>
                                {!notif.read && (
                                  <span className="size-2 rounded-full bg-brand-teal shrink-0" />
                                )}
                              </div>
                              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                {notif.message}
                              </p>
                              <p className="text-xs text-muted-foreground/60 mt-1.5 flex items-center gap-1">
                                <Clock className="size-3" />
                                {timeAgo(notif.createdAt)}
                              </p>
                            </div>
                            {/* Actions */}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 rounded-lg text-muted-foreground hover:text-destructive shrink-0"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNotifToDelete(notif);
                                setDeleteNotifOpen(true);
                              }}
                              disabled={deletingNotif === notif.id}
                            >
                              {deletingNotif === notif.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Trash2 className="size-4" />
                              )}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>

        {/* ============================================================= */}
        {/* TAB 2: Send Reminder */}
        {/* ============================================================= */}
        <TabsContent value="reminder" className="mt-4 space-y-4">
          {/* PG Filter for tenants */}
          {pgs.length > 0 && (
            <div className="flex items-center gap-3 flex-wrap">
              <Building2 className="size-4 text-muted-foreground shrink-0" />
              <Select value={reminderPG} onValueChange={(v) => { setReminderPG(v); setSelectedTenants(new Set()); }}>
                <SelectTrigger className="w-full sm:w-64 h-10 rounded-lg">
                  <SelectValue placeholder="Filter by PG" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All PGs</SelectItem>
                  {pgs.map((pg) => (
                    <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedTenants.size > 0 && (
                <Badge className={`${BADGE.cyan} rounded-full px-2.5 py-0.5 text-xs`}>
                  {selectedTenants.size} selected
                </Badge>
              )}
            </div>
          )}

          {/* Tenant Selection */}
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Users className="size-4 text-brand-teal" />
                  Select Tenants
                </CardTitle>
                {filteredTenants.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="select-all-tenants"
                      checked={selectedTenants.size === filteredTenants.length && filteredTenants.length > 0}
                      onCheckedChange={toggleSelectAllTenants}
                    />
                    <Label htmlFor="select-all-tenants" className="text-xs text-muted-foreground cursor-pointer">
                      Select All
                    </Label>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {loadingTenants ? (
                <div className="space-y-2">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="size-5 rounded" />
                      <Skeleton className="h-4 flex-1" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                  ))}
                </div>
              ) : filteredTenants.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No active tenants found
                </p>
              ) : (
                <ScrollArea className="max-h-48 overflow-y-auto">
                  <div className="space-y-1">
                    {filteredTenants.map((tenant) => (
                      <div
                        key={tenant.id}
                        className={`flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer ${
                          selectedTenants.has(tenant.id) ? 'bg-brand-teal/5' : ''
                        }`}
                        onClick={() => toggleTenantSelection(tenant.id)}
                      >
                        <Checkbox
                          checked={selectedTenants.has(tenant.id)}
                          onCheckedChange={() => toggleTenantSelection(tenant.id)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{tenant.name}</p>
                          <p className="text-xs text-muted-foreground">{tenant.phone}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-brand-teal">{getPGName(tenant.pgId)}</p>
                          {tenant.rentAmount && (
                            <p className="text-xs text-muted-foreground">\u20B9{tenant.rentAmount.toLocaleString('en-IN')}/mo</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          {/* Quick Templates */}
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="size-4 text-brand-teal" />
                Quick Templates
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {REMINDER_TEMPLATES.map((tpl) => (
                  <Button
                    key={tpl.id}
                    variant={selectedTemplate === tpl.id ? 'default' : 'outline'}
                    className={`rounded-lg h-auto py-3 flex flex-col items-center gap-2 text-xs ${
                      selectedTemplate === tpl.id
                        ? 'bg-brand-teal hover:bg-brand-teal/90 text-white'
                        : 'border-border'
                    }`}
                    onClick={() => handleTemplateSelect(tpl.id)}
                  >
                    <tpl.icon className="size-5" />
                    {tpl.label}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Message Form */}
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Mail className="size-4 text-brand-teal" />
                Compose Reminder
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input
                  placeholder="Reminder title"
                  value={reminderTitle}
                  onChange={(e) => setReminderTitle(e.target.value)}
                  className="rounded-lg"
                />
              </div>
              <div className="space-y-2">
                <Label>Message</Label>
                <Textarea
                  placeholder="Type your message or select a template above..."
                  rows={4}
                  value={reminderMessage}
                  onChange={(e) => setReminderMessage(e.target.value)}
                  className="rounded-lg resize-none"
                />
              </div>
              <div className="space-y-2">
                <Label>Channel</Label>
                <Select value={reminderChannel} onValueChange={(v) => setReminderChannel(v as 'whatsapp' | 'in_app' | 'both')}>
                  <SelectTrigger className="w-full sm:w-64 h-10 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">
                      <span className="flex items-center gap-2">
                        <MessageCircle className="size-3.5 text-green-600" />
                        <Mail className="size-3.5 text-blue-600" />
                        WhatsApp + In-App
                      </span>
                    </SelectItem>
                    <SelectItem value="whatsapp">
                      <span className="flex items-center gap-2">
                        <MessageCircle className="size-3.5 text-green-600" />
                        WhatsApp Only
                      </span>
                    </SelectItem>
                    <SelectItem value="in_app">
                      <span className="flex items-center gap-2">
                        <Mail className="size-3.5 text-blue-600" />
                        In-App Only
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Preview */}
              {showPreview && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                >
                  <Separator className="my-3" />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-semibold">Preview ({getPreviewMessages().length} recipients)</Label>
                      <Button variant="ghost" size="sm" className="text-xs" onClick={() => setShowPreview(false)}>
                        <X className="size-3 mr-1" />
                        Close
                      </Button>
                    </div>
                    <ScrollArea className="max-h-40 overflow-y-auto">
                      <div className="space-y-2">
                        {getPreviewMessages().map((preview, i) => (
                          <div key={i} className="p-2 rounded-lg bg-muted/50 text-sm">
                            <p className="font-medium text-foreground text-xs">{preview.name} ({preview.pgName})</p>
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{preview.message}</p>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                  <Separator className="my-3" />
                </motion.div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => setShowPreview((p) => !p)}
                  disabled={!reminderMessage.trim() || selectedTenants.size === 0}
                >
                  <Eye className="size-4 mr-1.5" />
                  {showPreview ? 'Hide Preview' : 'Preview'}
                </Button>
                <Button
                  className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-lg ml-auto"
                  onClick={() => openSendConfirm('reminder')}
                  disabled={!reminderMessage.trim() || selectedTenants.size === 0}
                >
                  {sending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Send className="size-4 mr-1.5" />}
                  Send to {selectedTenants.size} Tenant{selectedTenants.size !== 1 ? 's' : ''}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============================================================= */}
        {/* TAB 3: Mass Message */}
        {/* ============================================================= */}
        <TabsContent value="mass" className="mt-4 space-y-4">
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Radio className="size-4 text-brand-teal" />
                Broadcast Message
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Recipient Selector */}
              <div className="space-y-2">
                <Label>Recipients</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Select value={massRecipient} onValueChange={(v) => setMassRecipient(v as 'all' | 'by_pg')}>
                    <SelectTrigger className="w-full sm:w-64 h-10 rounded-lg">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Tenants ({tenants.length})</SelectItem>
                      <SelectItem value="by_pg">By PG</SelectItem>
                    </SelectContent>
                  </Select>
                  {massRecipient === 'by_pg' && (
                    <Select value={massPGId} onValueChange={setMassPGId}>
                      <SelectTrigger className="w-full sm:w-64 h-10 rounded-lg">
                        <SelectValue placeholder="Select PG" />
                      </SelectTrigger>
                      <SelectContent>
                        {pgs.map((pg) => (
                          <SelectItem key={pg.id} value={pg.id}>
                            {pg.name} ({tenants.filter((t) => t.pgId === pg.id).length} tenants)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {getMassRecipientCount()} tenant{getMassRecipientCount() !== 1 ? 's' : ''} will receive this message
                </p>
              </div>

              <div className="space-y-2">
                <Label>Title</Label>
                <Input
                  placeholder="Broadcast title"
                  value={massTitle}
                  onChange={(e) => setMassTitle(e.target.value)}
                  className="rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <Label>Message</Label>
                <Textarea
                  placeholder="Type your broadcast message..."
                  rows={5}
                  value={massMessage}
                  onChange={(e) => setMassMessage(e.target.value)}
                  className="rounded-lg resize-none"
                />
              </div>

              <div className="space-y-2">
                <Label>Channel</Label>
                <Select value={massChannel} onValueChange={(v) => setMassChannel(v as 'whatsapp' | 'in_app' | 'both')}>
                  <SelectTrigger className="w-full sm:w-64 h-10 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">
                      <span className="flex items-center gap-2">
                        <MessageCircle className="size-3.5 text-green-600" />
                        <Mail className="size-3.5 text-blue-600" />
                        WhatsApp + In-App
                      </span>
                    </SelectItem>
                    <SelectItem value="whatsapp">
                      <span className="flex items-center gap-2">
                        <MessageCircle className="size-3.5 text-green-600" />
                        WhatsApp Only
                      </span>
                    </SelectItem>
                    <SelectItem value="in_app">
                      <span className="flex items-center gap-2">
                        <Mail className="size-3.5 text-blue-600" />
                        In-App Only
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Preview */}
              {massMessage.trim() && (
                <div className="p-3 rounded-lg bg-muted/50 border">
                  <p className="text-xs font-semibold text-muted-foreground mb-1">
                    Preview to {getMassRecipientCount()} tenant{getMassRecipientCount() !== 1 ? 's' : ''}
                    {massRecipient === 'by_pg' && massPGId && ` in ${getPGName(massPGId)}`}
                  </p>
                  <p className="text-sm text-foreground whitespace-pre-wrap line-clamp-4">{massMessage}</p>
                </div>
              )}

              <Button
                className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-lg w-full sm:w-auto"
                onClick={() => openSendConfirm('mass')}
                disabled={!massMessage.trim() || (massRecipient === 'by_pg' && !massPGId) || getMassRecipientCount() === 0}
              >
                {sending ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Megaphone className="size-4 mr-1.5" />}
                Send Broadcast
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============================================================= */}
        {/* TAB 4: Sent History */}
        {/* ============================================================= */}
        <TabsContent value="history" className="mt-4 space-y-4">
          {/* Channel filter */}
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="size-4 text-muted-foreground shrink-0" />
            {[
              { id: 'all', label: 'All' },
              { id: 'WHATSAPP', label: 'WhatsApp' },
              { id: 'IN_APP', label: 'In-App' },
            ].map((pill) => (
              <Button
                key={pill.id}
                variant={historyFilter === pill.id ? 'default' : 'outline'}
                size="sm"
                className={`rounded-full text-xs h-7 px-3 ${
                  historyFilter === pill.id
                    ? 'bg-brand-teal hover:bg-brand-teal/90 text-white'
                    : 'border-border'
                }`}
                onClick={() => setHistoryFilter(pill.id)}
              >
                {pill.label}
              </Button>
            ))}
          </div>

          {/* Message Log */}
          {loadingHistory ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Card key={i} className="rounded-xl">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-10 rounded-lg shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-3 w-2/3" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredHistory.length === 0 ? (
            <Card className="border-dashed rounded-xl">
              <CardContent className="p-12 text-center">
                <div className="size-12 text-muted-foreground/30 flex items-center justify-center mx-auto mb-4">
                  <Send className="size-12" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">No Messages Sent</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {historyFilter !== 'all'
                    ? `No ${historyFilter === 'WHATSAPP' ? 'WhatsApp' : 'In-App'} messages found`
                    : 'Start by sending a reminder or broadcast message'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              <AnimatePresence>
                {filteredHistory.map((msg, index) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.03 }}
                  >
                    <Card className="rounded-xl hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          {/* Channel icon */}
                          <div className={`size-10 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            msg.channel === 'WHATSAPP'
                              ? 'bg-green-100 dark:bg-green-900/20'
                              : 'bg-blue-100 dark:bg-blue-900/20'
                          }`}>
                            {msg.channel === 'WHATSAPP' ? (
                              <MessageCircle className="size-5 text-green-600 dark:text-green-400" />
                            ) : (
                              <Mail className="size-5 text-blue-600 dark:text-blue-400" />
                            )}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-semibold text-foreground">
                                {msg.recipientName || msg.recipientPhone}
                              </h3>
                              {msg.isBulk && (
                                <Badge className={`${BADGE.purple} text-[10px] px-1.5 py-0 h-4 rounded-full`}>
                                  Bulk ({msg.recipientCount})
                                </Badge>
                              )}
                              <Badge className={`text-[10px] px-1.5 py-0 h-4 rounded-full ${
                                msg.channel === 'WHATSAPP'
                                  ? BADGE.green
                                  : BADGE.blue
                              }`}>
                                {msg.channel === 'WHATSAPP' ? 'WhatsApp' : 'In-App'}
                              </Badge>
                              <Badge className={`text-[10px] px-1.5 py-0 h-4 rounded-full ${
                                msg.status === 'SENT'
                                  ? BADGE.green
                                  : msg.status === 'DELIVERED'
                                  ? BADGE.blue
                                  : msg.status === 'FAILED'
                                  ? BADGE.red
                                  : BADGE.amber
                              }`}>
                                {msg.status}
                              </Badge>
                            </div>
                            {msg.title && (
                              <p className="text-xs font-medium text-foreground/80 mt-0.5">{msg.title}</p>
                            )}
                            <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{msg.message}</p>
                            <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground/60">
                              {msg.pgName && (
                                <span className="flex items-center gap-1">
                                  <Building2 className="size-3" />
                                  {msg.pgName}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Clock className="size-3" />
                                {timeAgo(msg.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Delete Notification Confirmation */}
      <ConfirmDialog
        open={deleteNotifOpen}
        onOpenChange={setDeleteNotifOpen}
        title="Delete Notification"
        description={`Are you sure you want to delete "${notifToDelete?.title}"? This action cannot be undone.`}
        onConfirm={handleDeleteNotif}
        loading={deletingNotif !== null}
        confirmLabel="Delete"
      />

      {/* Send Message Confirmation */}
      <Dialog open={sendConfirmOpen} onOpenChange={setSendConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="size-5 text-brand-teal" />
              {pendingAction === 'reminder' ? 'Send Reminder' : 'Send Broadcast'}
            </DialogTitle>
            <DialogDescription>
              {pendingAction === 'reminder'
                ? `You are about to send a reminder to ${selectedTenants.size} tenant${selectedTenants.size !== 1 ? 's' : ''} via ${reminderChannel === 'both' ? 'WhatsApp + In-App' : reminderChannel === 'whatsapp' ? 'WhatsApp' : 'In-App'}.`
                : `You are about to broadcast a message to ${getMassRecipientCount()} tenant${getMassRecipientCount() !== 1 ? 's' : ''}${massRecipient === 'by_pg' && massPGId ? ` in ${getPGName(massPGId)}` : ''} via ${massChannel === 'both' ? 'WhatsApp + In-App' : massChannel === 'whatsapp' ? 'WhatsApp' : 'In-App'}.`
              }
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline" className="rounded-lg" disabled={sending}>Cancel</Button>
            </DialogClose>
            <Button
              className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-lg"
              onClick={handleSendConfirm}
              disabled={sending}
            >
              {sending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Send className="size-4 mr-2" />}
              {pendingAction === 'reminder' ? 'Send Reminder' : 'Send Broadcast'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
