'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wallet, Receipt, Tag, CalendarDays, Plus, Trash2, Loader2, Check, BookOpen,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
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

const CATEGORIES = [
  { value: 'GROCERIES', label: 'Groceries', color: BADGE.green },
  { value: 'REPAIRS', label: 'Repairs', color: BADGE.orange },
  { value: 'BILLS', label: 'Bills', color: BADGE.blue },
  { value: 'STAFF', label: 'Staff', color: BADGE.purple },
  { value: 'SUPPLIES', label: 'Supplies', color: BADGE.cyan },
  { value: 'RENT', label: 'Rent', color: BADGE.indigo },
  { value: 'OTHER', label: 'Other', color: BADGE.gray },
];

const METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK', label: 'Bank Transfer' },
];

interface PGData { id: string; name: string; }
interface ExpenseEntry {
  id: string; pgId?: string; pgName?: string; date: string; category: string;
  amount: number; description?: string; method?: string;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const getCategoryInfo = (category: string) =>
  CATEGORIES.find((c) => c.value === category) || CATEGORIES[6];

const getMethodLabel = (method: string) =>
  METHODS.find((m) => m.value === method)?.label || method;

export default function ExpenseDiary() {
  const { showToast, currentUser } = useAppStore();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [filterPG, setFilterPG] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseEntry | null>(null);
  const [form, setForm] = useState({ pgId: '', date: '', category: 'GROCERIES', amount: '', description: '', method: 'CASH' });

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;
  const activeMonth = month || new Date().toISOString().slice(0, 7);

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-expenses', ownerId],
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

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-expenses', ownerId, activeMonth, filterPG],
    queryFn: async () => {
      const params = new URLSearchParams({ ownerId: String(ownerId), month: activeMonth });
      if (filterPG !== 'all') params.set('pgId', filterPG);
      const res = await authFetch(`/api/owner/expenses?${params}`);
      if (!res.ok) throw new Error('Failed to load expenses');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
    staleTime: 30_000,
  });

  // Array guards for entries + summary (fall back to computing from entries)
  const entries: ExpenseEntry[] = Array.isArray(data?.entries)
    ? data.entries
    : Array.isArray(data) ? data : [];
  const summary = (data && typeof data === 'object' && data.summary && typeof data.summary === 'object')
    ? data.summary : null;
  const total = Number(summary?.total ?? entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0));
  const count = Number(summary?.count ?? entries.length);
  const byCategory: Record<string, number> = (summary?.byCategory && typeof summary.byCategory === 'object' && !Array.isArray(summary.byCategory))
    ? summary.byCategory
    : entries.reduce<Record<string, number>>((acc, e) => {
        const key = e.category || 'OTHER';
        acc[key] = (acc[key] || 0) + (Number(e.amount) || 0);
        return acc;
      }, {});

  const topCategory = useMemo(() => {
    const sorted = Object.entries(byCategory)
      .map(([key, amount]) => ({ key, amount: Number(amount) || 0 }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    return sorted.length > 0 ? sorted[0] : null;
  }, [byCategory]);

  // Group entries by date, newest day first
  const groups = useMemo(() => {
    const byDate: Record<string, ExpenseEntry[]> = {};
    entries.forEach((e) => {
      const day = (e.date || '').slice(0, 10);
      if (!day) return;
      if (!byDate[day]) byDate[day] = [];
      byDate[day].push(e);
    });
    return Object.keys(byDate)
      .sort((a, b) => b.localeCompare(a))
      .map((day) => ({
        date: day,
        items: byDate[day],
        total: byDate[day].reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
      }));
  }, [entries]);

  const resetForm = () => setForm({ pgId: '', date: '', category: 'GROCERIES', amount: '', description: '', method: 'CASH' });

  const openAdd = () => {
    setForm({
      pgId: filterPG !== 'all' ? filterPG : (pgList[0]?.id || ''),
      date: new Date().toISOString().slice(0, 10),
      category: 'GROCERIES',
      amount: '',
      description: '',
      method: 'CASH',
    });
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      const res = await authFetch('/api/owner/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pgId: data.pgId, date: data.date, category: data.category,
          amount: Number(data.amount) || 0, description: data.description, method: data.method,
        }),
      });
      if (!res.ok) throw new Error('Failed to add expense');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-expenses'] }); toast.success('Expense added'); setAddOpen(false); resetForm(); },
    onError: () => toast.error('Failed to add expense'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/owner/expenses?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete expense');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-expenses'] }); showToast('Expense deleted'); setDeleteOpen(false); setDeleteTarget(null); },
    onError: () => toast.error('Failed to delete expense'),
  });

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expense Diary</h1>
          <p className="text-muted-foreground mt-1">Daily expenses, stored as easy as a diary</p>
        </div>
        <Dialog open={addOpen} onOpenChange={(v) => { setAddOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button onClick={openAdd} className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white shadow-md">
              <Plus className="size-4 mr-2" /> Add Expense
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2"><Label>PG *</Label>
                <Select value={form.pgId} onValueChange={(v) => setForm((p) => ({ ...p, pgId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select PG..." /></SelectTrigger>
                  <SelectContent>{pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Date *</Label><Input type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} /></div>
                <div className="space-y-2"><Label>Amount (₹) *</Label><Input type="number" min="0" placeholder="0" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></div>
              </div>
              <div className="space-y-2"><Label>Category *</Label>
                <Select value={form.category} onValueChange={(v) => setForm((p) => ({ ...p, category: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Description</Label><Input placeholder="e.g., Vegetables for the week" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} /></div>
              <div className="space-y-2"><Label>Payment Method</Label>
                <Select value={form.method} onValueChange={(v) => setForm((p) => ({ ...p, method: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button
                className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
                onClick={() => createMutation.mutate(form)}
                disabled={createMutation.isPending || !form.pgId || !form.date || (Number(form.amount) || 0) <= 0}
              >
                {createMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
                Add Expense
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="w-full sm:w-44"
        />
        <Select value={filterPG} onValueChange={setFilterPG}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All PGs" /></SelectTrigger>
          <SelectContent><SelectItem value="all">All PGs</SelectItem>{pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="h-full">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="bg-brand-teal/15 p-2.5 rounded-xl shrink-0"><Wallet className="size-5 text-brand-teal" /></div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">This Month Total</p>
              <p className="text-xl font-bold text-foreground">{formatCurrency(total)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-full">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="bg-blue-100 p-2.5 rounded-xl shrink-0"><Receipt className="size-5 text-blue-700" /></div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Entries</p>
              <p className="text-xl font-bold text-foreground">{count}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="h-full">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="bg-purple-100 p-2.5 rounded-xl shrink-0"><Tag className="size-5 text-purple-700" /></div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Top Category</p>
              <p className="text-base font-bold text-foreground truncate">
                {topCategory ? `${getCategoryInfo(topCategory.key).label} (${formatCurrency(topCategory.amount)})` : 'None'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category breakdown chips */}
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.some((c) => (byCategory[c.value] || 0) > 0) ? (
          CATEGORIES.filter((c) => (byCategory[c.value] || 0) > 0).map((c) => (
            <span key={c.value} className={`px-3 py-1.5 rounded-full text-xs font-medium ${c.color}`}>
              {c.label}: {formatCurrency(Number(byCategory[c.value]) || 0)}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">No category breakdown for this month</span>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : isError ? (
        /* Visible failure state — the page must never blank out silently */
        <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
          <Wallet className="size-12 text-destructive/60 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load expenses</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
          <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
        </CardContent></Card>
      ) : entries.length === 0 ? (
        <Card className="border-dashed"><CardContent className="p-12 text-center">
          <BookOpen className="size-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">No expenses recorded this month</h3>
          <p className="text-sm text-muted-foreground mt-1">Use &quot;Add Expense&quot; to start your diary</p>
        </CardContent></Card>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-3">
          <AnimatePresence>
            {groups.map((group, index) => (
              <motion.div key={group.date} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                <Card className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-3 mb-3 pb-2 border-b">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="size-4 text-brand-teal" />
                        <h3 className="font-semibold text-foreground">{formatDate(group.date)}</h3>
                      </div>
                      <span className="text-sm font-bold text-foreground">{formatCurrency(group.total)}</span>
                    </div>
                    <div className="space-y-2">
                      {group.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2">
                          <Badge className={`${getCategoryInfo(item.category).color} text-[10px] shrink-0`}>{getCategoryInfo(item.category).label}</Badge>
                          <span className="flex-1 text-sm text-foreground truncate">{(item.description || '').trim() || getCategoryInfo(item.category).label}</span>
                          {item.method && (
                            <Badge variant="outline" className="text-[10px] shrink-0 hidden sm:inline-flex">{getMethodLabel(item.method)}</Badge>
                          )}
                          <span className="text-sm font-semibold text-foreground shrink-0">{formatCurrency(Number(item.amount) || 0)}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0 text-destructive hover:bg-destructive/10"
                            onClick={() => { setDeleteTarget(item); setDeleteOpen(true); }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Expense</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget ? (deleteTarget.description || '').trim() || getCategoryInfo(deleteTarget.category).label : ''}</strong> ({deleteTarget ? formatCurrency(Number(deleteTarget.amount) || 0) : ''}) from your diary?
            </AlertDialogDescription>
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
