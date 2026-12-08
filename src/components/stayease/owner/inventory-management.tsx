'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, AlertTriangle, XCircle, Search, Plus, Minus, Edit2, Trash2,
  Loader2, Check,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  { value: 'SUPPLIES', label: 'Supplies', color: BADGE.cyan },
  { value: 'BILLS', label: 'Bills', color: BADGE.blue },
  { value: 'REPAIRS', label: 'Repairs', color: BADGE.orange },
  { value: 'OTHER', label: 'Other', color: BADGE.gray },
  { value: 'GENERAL', label: 'General', color: BADGE.purple },
];

const STATUS_BADGE: Record<string, string> = { OK: BADGE.green, LOW: BADGE.yellow, OUT: BADGE.red };
const STATUS_LABEL: Record<string, string> = { OK: 'In Stock', LOW: 'Low Stock', OUT: 'Out of Stock' };

interface PGData { id: string; name: string; }
interface InventoryItem {
  id: string; pgId?: string; pgName?: string; name: string; category: string;
  quantity: number; unit?: string; minQuantity?: number; status?: string; notes?: string;
}

const emptyForm = () => ({ pgId: '', name: '', category: 'GROCERIES', quantity: '', unit: 'pcs', minQuantity: '', notes: '' });

export default function InventoryManagement() {
  const { showToast, currentUser } = useAppStore();
  const queryClient = useQueryClient();
  const [filterPG, setFilterPG] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editItem, setEditItem] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState(emptyForm);

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-inventory', ownerId],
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
    queryKey: ['owner-inventory', ownerId, filterPG],
    queryFn: async () => {
      const params = new URLSearchParams({ ownerId: String(ownerId) });
      if (filterPG !== 'all') params.set('pgId', filterPG);
      const res = await authFetch(`/api/owner/inventory?${params}`);
      if (!res.ok) throw new Error('Failed to load inventory');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
    staleTime: 30_000,
  });
  // Array guard: accept both `{ items: [...] }` and a raw array payload
  const items: InventoryItem[] = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data) ? data : [];

  const filtered = useMemo(() => {
    if (!searchQuery) return items;
    const q = searchQuery.toLowerCase();
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, searchQuery]);

  const stats = useMemo(() => ({
    total: items.length,
    low: items.filter((i) => i.status === 'LOW').length,
    out: items.filter((i) => i.status === 'OUT').length,
  }), [items]);

  const getCategoryInfo = (category: string) =>
    CATEGORIES.find((c) => c.value === category) || CATEGORIES[5];

  const resetForm = () => setForm(emptyForm());

  const openAdd = () => {
    setForm({ ...emptyForm(), pgId: filterPG !== 'all' ? filterPG : (pgList[0]?.id || '') });
  };

  const openEdit = (item: InventoryItem) => {
    setEditItem(item);
    setForm({
      pgId: item.pgId || '',
      name: item.name,
      category: item.category || 'GENERAL',
      quantity: String(item.quantity ?? 0),
      unit: item.unit || 'pcs',
      minQuantity: String(item.minQuantity ?? 0),
      notes: item.notes || '',
    });
    setEditOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      const res = await authFetch('/api/owner/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pgId: data.pgId, name: data.name, category: data.category,
          quantity: Number(data.quantity) || 0, unit: data.unit,
          minQuantity: Number(data.minQuantity) || 0, notes: data.notes,
        }),
      });
      if (!res.ok) throw new Error('Failed to add item');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-inventory'] }); toast.success('Item added'); setAddOpen(false); resetForm(); },
    onError: () => toast.error('Failed to add item'),
  });

  const updateMutation = useMutation({
    mutationFn: async (data: typeof form & { id: string }) => {
      const res = await authFetch('/api/owner/inventory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: data.id, name: data.name, category: data.category,
          quantity: Number(data.quantity) || 0, unit: data.unit,
          minQuantity: Number(data.minQuantity) || 0, notes: data.notes,
        }),
      });
      if (!res.ok) throw new Error('Failed to update item');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-inventory'] }); toast.success('Item updated'); setEditOpen(false); setEditItem(null); },
    onError: () => toast.error('Failed to update item'),
  });

  const deltaMutation = useMutation({
    mutationFn: async ({ id, deltaQuantity }: { id: string; deltaQuantity: number }) => {
      const res = await authFetch('/api/owner/inventory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, deltaQuantity }),
      });
      if (!res.ok) throw new Error('Failed to update quantity');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-inventory'] }); showToast('Quantity updated'); },
    onError: () => toast.error('Failed to update quantity'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/owner/inventory?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete item');
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['owner-inventory'] }); toast.success('Item removed'); setDeleteOpen(false); setDeleteTarget(null); },
    onError: () => toast.error('Failed to remove item'),
  });

  const itemFormContent = (isEdit: boolean) => (
    <div className="space-y-4 pt-2">
      <div className="space-y-2"><Label>PG *</Label>
        <Select value={form.pgId} onValueChange={(v) => setForm((p) => ({ ...p, pgId: v }))}>
          <SelectTrigger><SelectValue placeholder="Select PG..." /></SelectTrigger>
          <SelectContent>{pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-2"><Label>Item Name *</Label><Input placeholder="e.g., Rice bags" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>Category *</Label>
          <Select value={form.category} onValueChange={(v) => setForm((p) => ({ ...p, category: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2"><Label>Unit</Label><Input placeholder="pcs / kg / litres" value={form.unit} onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))} /></div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label>Quantity</Label><Input type="number" min="0" value={form.quantity} onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))} /></div>
        <div className="space-y-2"><Label>Min Quantity (alert below)</Label><Input type="number" min="0" value={form.minQuantity} onChange={(e) => setForm((p) => ({ ...p, minQuantity: e.target.value }))} /></div>
      </div>
      <div className="space-y-2"><Label>Notes</Label><Textarea rows={2} placeholder="Supplier, storage location..." value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} /></div>
      <Button
        className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
        onClick={() => (isEdit && editItem ? updateMutation.mutate({ ...form, id: editItem.id }) : createMutation.mutate(form))}
        disabled={(isEdit ? updateMutation : createMutation).isPending || !form.name || !form.pgId}
      >
        {(isEdit ? updateMutation : createMutation).isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
        {isEdit ? 'Save Changes' : 'Add Item'}
      </Button>
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Inventory</h1>
          <p className="text-muted-foreground mt-1">Track PG supplies and get low-stock alerts</p>
        </div>
        <Dialog open={addOpen} onOpenChange={(v) => { setAddOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button onClick={openAdd} className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white shadow-md">
              <Plus className="size-4 mr-2" /> Add Item
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">{itemFormContent(false)}</DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Package, label: 'Total Items', value: stats.total, color: 'bg-brand-teal/15 text-brand-teal' },
          { icon: AlertTriangle, label: 'Low Stock', value: stats.low, color: 'bg-amber-100 text-amber-700' },
          { icon: XCircle, label: 'Out of Stock', value: stats.out, color: 'bg-red-100 text-red-700' },
        ].map((s) => (
          <Card key={s.label} className="h-full">
            <CardContent className="p-3 flex items-center gap-3">
              <div className={`p-2 rounded-xl shrink-0 ${s.color}`}><s.icon className="size-4" /></div>
              <div className="min-w-0">
                <p className="text-lg font-bold text-foreground leading-none">{s.value}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input placeholder="Search by item name..." className="pl-10" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>
        <Select value={filterPG} onValueChange={setFilterPG}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All PGs" /></SelectTrigger>
          <SelectContent><SelectItem value="all">All PGs</SelectItem>{pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5 w-fit">
        <Package className="size-3.5 mr-1.5" />{filtered.length} Item{filtered.length !== 1 ? 's' : ''}
      </Badge>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <Card key={i} className="animate-pulse"><CardContent className="p-6"><div className="h-28 bg-muted rounded" /></CardContent></Card>)}
        </div>
      ) : isError ? (
        /* Visible failure state — the page must never blank out silently */
        <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
          <Package className="size-12 text-destructive/60 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load inventory</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
          <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
        </CardContent></Card>
      ) : filtered.length === 0 ? (
        <Card className="border-dashed"><CardContent className="p-12 text-center">
          <Package className="size-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">No Items Found</h3>
          <p className="text-sm text-muted-foreground mt-1">{pgList.length === 0 ? 'Add a PG property first, then track its supplies' : 'Click "Add Item" to start tracking supplies'}</p>
        </CardContent></Card>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence>
              {filtered.map((item, index) => {
                const catInfo = getCategoryInfo(item.category);
                return (
                  <motion.div key={item.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                    <Card className="hover:shadow-md transition-shadow h-full">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-foreground truncate">{item.name}</h3>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <Badge className={`${catInfo.color} text-[10px]`}>{catInfo.label}</Badge>
                              {filterPG === 'all' && item.pgName && <span className="text-[10px] text-muted-foreground truncate">{item.pgName}</span>}
                            </div>
                          </div>
                          <Badge className={`${STATUS_BADGE[item.status || 'OK'] || BADGE.gray} text-[10px] shrink-0`}>
                            {STATUS_LABEL[item.status || 'OK'] || item.status}
                          </Badge>
                        </div>

                        <div className="mt-3 flex items-end gap-2 flex-wrap">
                          <span className="text-2xl font-bold text-foreground leading-none">{Number(item.quantity) || 0}</span>
                          <span className="text-sm text-muted-foreground">{item.unit || 'pcs'}</span>
                          <span className="text-xs text-muted-foreground ml-auto">Min: {Number(item.minQuantity) || 0} {item.unit || 'pcs'}</span>
                        </div>

                        {item.notes && <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{item.notes}</p>}

                        <div className="mt-4 grid grid-cols-4 gap-2">
                          <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => deltaMutation.mutate({ id: item.id, deltaQuantity: -1 })} disabled={deltaMutation.isPending}>
                            <Minus className="size-3.5" />
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => deltaMutation.mutate({ id: item.id, deltaQuantity: 1 })} disabled={deltaMutation.isPending}>
                            <Plus className="size-3.5" />
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => openEdit(item)}>
                            <Edit2 className="size-3.5" /> Edit
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 text-xs text-destructive hover:bg-destructive/10" onClick={() => { setDeleteTarget(item); setDeleteOpen(true); }}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={(v) => { setEditOpen(v); if (!v) setEditItem(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit Item</DialogTitle></DialogHeader>
          {itemFormContent(true)}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Inventory Item</AlertDialogTitle>
            <AlertDialogDescription>Are you sure you want to remove <strong>{deleteTarget?.name}</strong> from your inventory?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (deleteTarget) deleteMutation.mutate(deleteTarget.id); }} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Trash2 className="size-4 mr-2" />}Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
