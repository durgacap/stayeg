'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Megaphone, Bell, Send, Trash2, Loader2, Check, Users, Clock,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { BADGE } from '@/lib/constants';

interface PGData { id: string; name: string; }
interface ActiveTenant {
  id: string; name: string; pgId?: string; pgName?: string;
  roomCode?: string; bedNumber?: number | string;
}
interface Announcement {
  id: string; title: string; message: string; audience: string; pgName?: string;
  recipientCount?: number; deliveredCount?: number; sentBy?: string; createdAt: string;
}

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const timeAgo = (date: string) => {
  const ts = new Date(date).getTime();
  if (!Number.isFinite(ts)) return '';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date);
};

export default function Announcements() {
  const { showToast, currentUser } = useAppStore();
  const queryClient = useQueryClient();
  const [pgId, setPgId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'ALL' | 'SELECTED'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-announcements', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
  });
  // Array guard: a non-array payload (e.g. an error object) must never leak into .map()
  const pgList: PGData[] = Array.isArray(pgs) ? pgs : [];

  // Derived selection (no effect): fall back to the first PG so the composer is ready
  const activePgId = pgId || pgList[0]?.id || '';

  const { data: tenantsData, isLoading: tenantsLoading } = useQuery({
    queryKey: ['owner-tenants-active', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/tenants?ownerId=${ownerId}&status=ACTIVE`);
      if (!res.ok) throw new Error('Failed to load tenants');
      return res.json();
    },
    enabled: !!ownerId && audience === 'SELECTED',
    retry: 2,
    staleTime: 30_000,
  });
  // Array guard: the endpoint returns a flat tenant array
  const activeTenants: ActiveTenant[] = Array.isArray(tenantsData)
    ? tenantsData
    : Array.isArray(tenantsData?.tenants) ? tenantsData.tenants : [];

  const tenantRows = useMemo(
    () => activeTenants.filter((t) => t.pgId === activePgId),
    [activeTenants, activePgId]
  );

  const { data: historyData, isLoading: isLoadingHistory, isError: isErrorHistory, refetch } = useQuery({
    queryKey: ['owner-announcements', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/owner/announcements?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to load announcements');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
    staleTime: 30_000,
  });
  // Array guard + newest first
  const history: Announcement[] = useMemo(() => {
    const list: Announcement[] = Array.isArray(historyData?.announcements)
      ? historyData.announcements
      : Array.isArray(historyData) ? historyData : [];
    return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [historyData]);

  const handlePGChange = (value: string) => {
    setPgId(value);
    setSelectedIds([]);
  };

  const toggleTenant = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const sendDisabled = !activePgId || !title.trim() || !message.trim() ||
    (audience === 'SELECTED' && selectedIds.length === 0);

  const sendMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {
        pgId: activePgId,
        title: title.trim(),
        message: message.trim(),
        audience,
      };
      if (audience === 'SELECTED') body.tenantIds = selectedIds;
      const res = await authFetch('/api/owner/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Failed to send announcement');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(`Sent to ${Number(data?.recipientCount) || 0} tenant(s)`);
      queryClient.invalidateQueries({ queryKey: ['owner-announcements'] });
      setTitle('');
      setMessage('');
      setSelectedIds([]);
    },
    onError: () => toast.error('Failed to send announcement'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/owner/announcements?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete announcement');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-announcements'] }); showToast('Announcement deleted'); setDeleteOpen(false); setDeleteTarget(null); },
    onError: () => toast.error('Failed to delete announcement'),
  });

  const audienceButtonClass = (value: 'ALL' | 'SELECTED') =>
    `flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all inline-flex items-center justify-center gap-1.5 ${
      audience === value
        ? 'bg-brand-teal/15 text-brand-teal ring-2 ring-offset-1 ring-current'
        : 'bg-muted text-muted-foreground hover:bg-muted'
    }`;

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Announcements</h1>
          <p className="text-muted-foreground mt-1">Send updates to your tenants instantly</p>
        </div>
        <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5 w-fit">
          <Megaphone className="size-3.5 mr-1.5" />{history.length} Sent
        </Badge>
      </div>

      {/* Composer */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center gap-2">
            <div className="bg-brand-teal/15 p-2 rounded-lg"><Megaphone className="size-4 text-brand-teal" /></div>
            <h2 className="font-semibold text-foreground">Compose Announcement</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>PG *</Label>
              <Select value={activePgId} onValueChange={handlePGChange}>
                <SelectTrigger><SelectValue placeholder="Select PG..." /></SelectTrigger>
                <SelectContent>{pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Title *</Label>
              <Input placeholder="e.g., Water supply maintenance tomorrow" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2"><Label>Message *</Label>
            <Textarea rows={4} placeholder="Write your announcement..." value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Audience</Label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAudience('ALL')} className={audienceButtonClass('ALL')}>
                <Users className="size-3.5" />All Tenants
              </button>
              <button type="button" onClick={() => setAudience('SELECTED')} className={audienceButtonClass('SELECTED')}>
                <Megaphone className="size-3.5" />Selected Tenants
              </button>
            </div>
          </div>
          {audience === 'SELECTED' && (
            <div className="space-y-2">
              <Label>Selected Tenants ({selectedIds.length})</Label>
              {tenantsLoading ? (
                <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-11 rounded-lg" />)}</div>
              ) : tenantRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{activePgId ? 'No active tenants in this PG.' : 'Select a PG first.'}</p>
              ) : (
                <div className="max-h-[60vh] overflow-y-auto space-y-2 pr-1">
                  {tenantRows.map((t) => (
                    <label key={t.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 hover:bg-muted/50 cursor-pointer">
                      <Checkbox checked={selectedIds.includes(t.id)} onCheckedChange={() => toggleTenant(t.id)} />
                      <span className="flex-1 text-sm font-medium text-foreground truncate">{t.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {[t.roomCode ? `Room ${t.roomCode}` : '', t.bedNumber ? `Bed ${t.bedNumber}` : ''].filter(Boolean).join(' · ')}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end">
            <Button
              className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
              onClick={() => sendMutation.mutate()}
              disabled={sendDisabled || sendMutation.isPending}
            >
              {sendMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Send className="size-4 mr-2" />}
              Send Announcement
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* History */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-brand-teal" />
          <h2 className="text-lg font-semibold text-foreground">Sent History</h2>
        </div>

        {isLoadingHistory ? (
          <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
        ) : isErrorHistory ? (
          /* Visible failure state — the page must never blank out silently */
          <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
            <Bell className="size-12 text-destructive/60 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load announcements</h3>
            <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
            <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
          </CardContent></Card>
        ) : history.length === 0 ? (
          <Card className="border-dashed"><CardContent className="p-12 text-center">
            <Megaphone className="size-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-muted-foreground">No Announcements Yet</h3>
            <p className="text-sm text-muted-foreground mt-1">Compose your first announcement above</p>
          </CardContent></Card>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-3">
            <AnimatePresence>
              {history.map((a, index) => (
                <motion.div key={a.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                  <Card className="hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="bg-brand-teal/15 p-2.5 rounded-xl shrink-0">
                            <Megaphone className="size-4 text-brand-teal" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-semibold text-foreground truncate">{a.title}</h3>
                            <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap break-words">{a.message}</p>
                            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                              <Badge className={`${a.audience === 'SELECTED' ? BADGE.purple : BADGE.blue} text-[10px]`}>
                                {a.audience === 'SELECTED' ? 'Selected Tenants' : 'All Tenants'}
                              </Badge>
                              <Badge className={`${BADGE.green} text-[10px]`}>
                                {Number(a.deliveredCount) || 0}/{Number(a.recipientCount) || 0} delivered
                              </Badge>
                              {a.pgName && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground border-border">{a.pgName}</Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="size-3" />{timeAgo(a.createdAt)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive hover:bg-destructive/10"
                            onClick={() => { setDeleteTarget(a); setDeleteOpen(true); }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Announcement</AlertDialogTitle>
            <AlertDialogDescription>Are you sure you want to delete <strong>{deleteTarget?.title}</strong>? This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (deleteTarget) deleteMutation.mutate(deleteTarget.id); }} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Trash2 className="size-4 mr-2" />}Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
