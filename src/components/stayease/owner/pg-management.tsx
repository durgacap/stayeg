'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  Plus, Edit2, Building2, MapPin, Star, BedDouble, ChevronDown, ChevronUp, Check, Loader2,
  Trash2, Search, Filter, Eye, EyeOff, AlertCircle, Images, Copy,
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
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from '@/components/ui/tooltip';
import ImageUpload from './image-upload';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { AMENITIES_LIST, STATUSES, BADGE, CITIES } from '@/lib/constants';
import type { PG } from '@/lib/types';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

/** Normalize the images field (CSV string or string[] from the API) into a clean URL array. */
const parseImages = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((i): i is string => typeof i === 'string' && i.trim().length > 0);
  if (typeof raw === 'string') return raw.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
};

/** Publish state — the API returns the raw Supabase column `is_published`. */
const isPgPublished = (pg: PG) => pg.isPublished === true || pg.is_published === true;

export default function PGManagement() {
  const { showToast, setSelectedPG, currentUser } = useAppStore();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [expandedPG, setExpandedPG] = useState<string | null>(null);
  const [editPG, setEditPG] = useState<PG | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PG | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const EMPTY_FORM = {
    name: '', address: '', city: 'Bangalore', gender: 'UNISEX' as string,
    price: '', securityDeposit: '', description: '', amenities: [] as string[], images: [] as string[],
  };
  const [form, setForm] = useState(EMPTY_FORM);

  const ownerId = currentUser?.id;

  const { data: pgs, isLoading } = useQuery({
    queryKey: ['owner-pgs', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
  });

  const filteredPGs = useMemo(() => {
    if (!pgs) return [];
    let result = [...pgs];
    if (filterStatus !== 'all') {
      result = result.filter((pg: PG) => pg.status === filterStatus);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((pg: PG) =>
        pg.name.toLowerCase().includes(q) || pg.address.toLowerCase().includes(q) || pg.city.toLowerCase().includes(q)
      );
    }
    return result;
  }, [pgs, filterStatus, searchQuery]);

  const createMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      const res = await authFetch('/api/pgs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          ownerId,
          price: Number(data.price) || 0,
          securityDeposit: Number(data.securityDeposit) || 0,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to create PG');
      return body;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-pgs'] });
      queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
      showToast('PG created! Add rooms & beds, then toggle Publish to go live.');
      setAddOpen(false);
      setForm(EMPTY_FORM);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create PG'),
  });

  const updateMutation = useMutation({
    mutationFn: async (data: typeof form & { id: string }) => {
      const res = await authFetch('/api/pgs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: data.id,
          name: data.name,
          address: data.address,
          city: data.city,
          gender: data.gender,
          price: Number(data.price) || 0,
          securityDeposit: Number(data.securityDeposit) || 0,
          description: data.description,
          amenities: data.amenities,
          images: data.images,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to update PG');
      return body;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-pgs'] });
      queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
      showToast('PG updated successfully!');
      setEditOpen(false);
      setEditPG(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update PG'),
  });

  // Publish / unpublish — backend guards publish=true behind >=1 bookable bed
  // (AVAILABLE/RESERVED) and returns 409 with a helpful message otherwise.
  const publishMutation = useMutation({
    mutationFn: async ({ id, publish }: { id: string; publish: boolean; status?: string }) => {
      const res = await authFetch('/api/pgs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isPublished: publish }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const error = new Error(body?.error || (publish ? 'Failed to publish PG' : 'Failed to unpublish PG')) as Error & { status?: number };
        error.status = res.status;
        throw error;
      }
      return body;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['owner-pgs'] });
      queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
      if (variables.publish) {
        showToast(
          variables.status === 'REJECTED'
            ? 'Publish saved — update your listing for review before it goes live.'
            : 'PG is now LIVE — tenants can find your vacant beds and contact you!'
        );
      } else {
        showToast('PG unpublished — hidden from public search');
      }
    },
    onError: (error) => {
      const err = error as Error & { status?: number };
      const message = err.message || 'Something went wrong';
      if (err.status === 409) {
        toast.error(message, {
          description: 'Open Rooms & Beds (bed icon on the PG card) to add a bookable bed first.',
        });
      } else {
        toast.error(message);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/pgs?id=${id}`, { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to delete PG');
      return body;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-pgs'] });
      queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
      showToast('PG deleted successfully!');
      setDeleteOpen(false);
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete PG'),
  });

  const toggleAmenity = (amenityId: string) => {
    setForm(prev => {
      const raw = prev.amenities as unknown;
      const list = Array.isArray(raw) ? raw :
        typeof raw === 'string' ? (raw as string).split(',').filter(Boolean) : [];
      return {
        ...prev,
        amenities: list.includes(amenityId)
          ? list.filter(a => a !== amenityId)
          : [...list, amenityId],
      };
    });
  };

  const openEdit = (pg: PG) => {
    setEditPG(pg);
    setForm({
      name: pg.name,
      address: pg.address,
      city: pg.city,
      gender: pg.gender,
      price: String(pg.price),
      securityDeposit: String(pg.securityDeposit),
      description: pg.description || '',
      amenities: typeof pg.amenities === 'string' ? pg.amenities.split(',').filter(Boolean) : pg.amenities || [],
      images: parseImages(pg.images),
    });
    setEditOpen(true);
  };

  const handleEditSave = () => {
    if (!editPG) return;
    updateMutation.mutate({ ...form, id: editPG.id });
  };

  const genderBadgeColor = (g: string) => {
    switch (g) {
      case 'MALE': return 'bg-sky-100 text-sky-700';
      case 'FEMALE': return 'bg-pink-100 text-pink-700';
      default: return 'bg-purple-100 text-purple-700';
    }
  };

  const getOccupancy = (pg: PG) => {
    const rooms = pg.rooms || [];
    const totalBeds = rooms.reduce((sum, r) => sum + (r.beds?.length || 0), 0);
    const occupied = rooms.reduce(
      (sum, r) => sum + (r.beds?.filter((b: { status: string }) => b.status === 'OCCUPIED').length || 0), 0
    );
    return { total: totalBeds, occupied, rate: totalBeds > 0 ? Math.round((occupied / totalBeds) * 100) : 0 };
  };

  // Beds a tenant can see/book right now (mirrors the backend AVAILABLE publish guard).
  const getBookableBeds = (pg: PG) => {
    const rooms = pg.rooms || [];
    return rooms.reduce(
      (sum, r) => sum + (r.beds?.filter((b: { status: string }) => b.status === 'AVAILABLE').length || 0), 0
    );
  };

  const copyPublicLink = async (pg: PG) => {
    const url = `${window.location.origin}/?pg=${encodeURIComponent(pg.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Public PG link copied — share it on WhatsApp!');
    } catch {
      toast.info(url);
    }
  };

  const parseAmenities = (formState: typeof form) => {
    const raw = formState.amenities as unknown;
    return Array.isArray(raw) ? raw :
      typeof raw === 'string' ? (raw as string).split(',').filter(Boolean) : [];
  };

  const pgFormContent = (isEdit: boolean, mutation: typeof createMutation | typeof updateMutation) => (
    <div className="space-y-4 pt-2">
      <div className="space-y-2">
        <Label>PG Name *</Label>
        <Input placeholder="e.g., Sunrise PG - Koramangala" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
      </div>
      <div className="space-y-2">
        <Label>Address *</Label>
        <Textarea placeholder="Full address" value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>City *</Label>
          <Select value={form.city} onValueChange={v => setForm(p => ({ ...p, city: v }))}>
            <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
            <SelectContent>
              {CITIES.map(city => (
                <SelectItem key={city} value={city}>{city}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Gender Type</Label>
          <Select value={form.gender} onValueChange={v => setForm(p => ({ ...p, gender: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="MALE">Boys</SelectItem>
              <SelectItem value="FEMALE">Girls</SelectItem>
              <SelectItem value="UNISEX">Unisex</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Monthly Rent (&#8377;) *</Label>
          <Input type="number" placeholder="12000" value={form.price} onChange={e => setForm(p => ({ ...p, price: e.target.value }))} />
        </div>
        <div className="space-y-2">
          <Label>Security Deposit (&#8377;)</Label>
          <Input type="number" placeholder="24000" value={form.securityDeposit} onChange={e => setForm(p => ({ ...p, securityDeposit: e.target.value }))} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Description</Label>
        <Textarea placeholder="Describe your PG..." rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
      </div>
      <div className="space-y-2">
        <Label>Amenities</Label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {AMENITIES_LIST.map(amenity => (
            <label key={amenity.id} className="flex items-center gap-2 text-sm cursor-pointer p-1.5 rounded-lg hover:bg-muted">
              <Checkbox
                checked={parseAmenities(form).includes(amenity.id)}
                onCheckedChange={() => toggleAmenity(amenity.id)}
              />
              <span className="text-foreground">{amenity.label}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Label>Photos</Label>
        <ImageUpload
          images={form.images}
          onImagesChange={(images) => setForm(p => ({ ...p, images }))}
          maxFiles={10}
          label="PG Photos"
          description="Upload real photos of your PG — the first photo becomes the cover tenants see."
        />
      </div>
      <Button
        className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
        onClick={() => isEdit ? handleEditSave() : createMutation.mutate(form)}
        disabled={mutation.isPending || !form.name || !form.address}
      >
        {mutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
        {isEdit ? 'Save Changes' : 'Create PG Property'}
      </Button>
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">My PG Properties</h1>
          <p className="text-muted-foreground mt-1">Manage your PG accommodations</p>
        </div>
        <Dialog open={addOpen} onOpenChange={(open) => { setAddOpen(open); if (open) { setEditPG(null); setForm(EMPTY_FORM); } }}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white shadow-md">
              <Plus className="size-4 mr-2" /> Add New PG
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Add New PG Property</DialogTitle>
            </DialogHeader>
            {pgFormContent(false, createMutation)}
          </DialogContent>
        </Dialog>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input placeholder="Search by name, address, city..." className="pl-10" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-full sm:w-48">
            <Filter className="size-4 mr-2 text-muted-foreground" />
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="APPROVED">Approved</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="REJECTED">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* PG count badge */}
      <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5 w-fit">
        <Building2 className="size-3.5 mr-1.5" />
        {filteredPGs.length} PG{filteredPGs.length !== 1 ? 's' : ''}
      </Badge>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-40 bg-muted rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredPGs.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <Building2 className="size-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-muted-foreground">No PG Properties Found</h3>
            <p className="text-sm text-muted-foreground mt-1">
              {pgs?.length === 0 ? 'Add your first PG property to get started' : 'Try adjusting your search or filters'}
            </p>
            {pgs?.length === 0 && (
              <Button className="mt-4 bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={() => setAddOpen(true)}>
                <Plus className="size-4 mr-2" /> Add Your First PG
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AnimatePresence>
            {filteredPGs.map((pg: PG, index: number) => {
              const occupancy = getOccupancy(pg);
              const isExpanded = expandedPG === pg.id;
              const images = parseImages(pg.images);
              const bookableBeds = getBookableBeds(pg);
              const published = isPgPublished(pg);
              const noBeds = occupancy.total === 0;
              const allFull = occupancy.total > 0 && bookableBeds === 0;
              return (
                <motion.div
                  key={pg.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <Card className="gap-0 overflow-hidden py-0 transition-all duration-200 hover:shadow-md">
                    {/* Cover photo — first uploaded image; neutral gradient placeholder when empty */}
                    <div className="relative h-40 w-full shrink-0 bg-muted">
                      {images[0] ? (
                        <img src={images[0]} alt={`${pg.name} cover photo`} className="h-40 w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-40 w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-brand-deep via-brand-teal to-brand-deep">
                          <Building2 className="size-10 text-white/80" />
                          <p className="text-xs font-medium text-white/70">No photos yet — add some via Edit</p>
                        </div>
                      )}
                      <div className="absolute left-3 top-3">
                        {published ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/95 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                            <Eye className="size-3" /> Published
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-sm">
                            <EyeOff className="size-3" /> Draft
                          </span>
                        )}
                      </div>
                      {images.length > 0 && (
                        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white">
                          <Images className="size-3" /> {images.length}
                        </span>
                      )}
                    </div>
                    {images.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto px-4 pt-4 md:px-5">
                        {images.slice(1, 5).map((img, i) => (
                          <img
                            key={`${pg.id}-thumb-${i}`}
                            src={img}
                            alt={`${pg.name} photo ${i + 2}`}
                            className="h-12 w-16 shrink-0 rounded-lg border border-border object-cover"
                            loading="lazy"
                          />
                        ))}
                        {images.length > 5 && (
                          <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-muted text-xs font-medium text-muted-foreground">
                            +{images.length - 5}
                          </div>
                        )}
                      </div>
                    )}
                    <CardContent className="p-4 md:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-foreground truncate">{pg.name}</h3>
                            <Badge className={genderBadgeColor(pg.gender)}>
                              {pg.gender === 'MALE' ? 'Boys' : pg.gender === 'FEMALE' ? 'Girls' : 'Unisex'}
                            </Badge>
                            <Badge className={STATUSES.PG[pg.status as keyof typeof STATUSES.PG]?.color}>
                              {STATUSES.PG[pg.status as keyof typeof STATUSES.PG]?.label || pg.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-1.5 mt-2 text-sm text-muted-foreground">
                            <MapPin className="size-3.5 shrink-0" />
                            <span className="truncate">{pg.address}, {pg.city}</span>
                          </div>
                          <div className="flex items-center gap-4 mt-3">
                            <div className="flex items-center gap-1">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" />
                              <span className="text-sm font-medium text-foreground">
                                {pg.rating != null && Number(pg.rating) > 0 ? Number(pg.rating).toFixed(1) : 'New'}
                              </span>
                              {pg.totalReviews != null && Number(pg.totalReviews) > 0 && (
                                <span className="text-xs text-muted-foreground">({pg.totalReviews})</span>
                              )}
                            </div>
                            <div className="text-sm font-semibold text-brand-teal">{formatCurrency(pg.price)}/mo</div>
                          </div>
                          <div className="flex items-center gap-4 mt-3 text-sm">
                            <span className="text-muted-foreground"><BedDouble className="size-3.5 inline mr-1" />{occupancy.total} beds</span>
                            <span className="text-emerald-600 font-medium">{occupancy.rate}% occupied</span>
                          </div>
                          <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-brand-deep to-brand-teal rounded-full transition-all duration-500"
                              style={{ width: `${occupancy.rate}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex flex-col gap-2 shrink-0">
                          <Button variant="outline" size="icon" className="size-8" title="Edit PG & Photos" aria-label={`Edit ${pg.name}`} onClick={() => openEdit(pg)}>
                            <Edit2 className="size-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="size-8"
                            title="Manage Rooms & Beds"
                            aria-label={`Manage rooms and beds for ${pg.name}`}
                            onClick={() => {
                              setSelectedPG(pg);
                              useAppStore.getState().setCurrentView('OWNER_ROOMS');
                            }}
                          >
                            <BedDouble className="size-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="size-8 text-destructive hover:bg-destructive/10"
                            title="Delete PG"
                            aria-label={`Delete ${pg.name}`}
                            onClick={() => { setDeleteTarget(pg); setDeleteOpen(true); }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Publish / unpublish control */}
                      <div className="mt-3 rounded-xl border border-border/60 bg-muted/40 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            {noBeds && !published ? (
                              <TooltipProvider delayDuration={100}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span tabIndex={0} className="inline-flex rounded-full">
                                      <Switch checked={false} disabled aria-label={`Publish ${pg.name}`} />
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-[240px] text-xs">
                                    Add beds first — publish needs at least 1 available bed
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            ) : (
                              <Switch
                                checked={published}
                                disabled={publishMutation.isPending && publishMutation.variables?.id === pg.id}
                                onCheckedChange={(v) => publishMutation.mutate({ id: pg.id, publish: v, status: pg.status })}
                                aria-label={published ? `Unpublish ${pg.name}` : `Publish ${pg.name}`}
                                className="data-[state=checked]:bg-emerald-500"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {published ? (
                                  <Badge className="gap-1 border border-emerald-200 bg-emerald-100 text-emerald-700">
                                    <Eye className="size-3" /> Published
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="gap-1 border-border bg-background text-muted-foreground">
                                    <EyeOff className="size-3" /> Draft
                                  </Badge>
                                )}
                                {allFull && (
                                  <Badge variant="outline" className="gap-1 border-amber-200 bg-amber-50 text-amber-800">
                                    <AlertCircle className="size-3" />
                                    All beds full — hidden from tenants
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {noBeds
                                  ? 'Add beds first — publish needs at least 1 available bed.'
                                  : allFull
                                    ? 'All beds are full — hidden from public search until a bed opens.'
                                    : published
                                      ? `Live on StayEg with ${bookableBeds} open bed${bookableBeds === 1 ? '' : 's'} — tenants can discover and contact you.`
                                      : `${bookableBeds} open bed${bookableBeds === 1 ? '' : 's'} waiting — toggle Publish to fill them faster.`}
                              </p>
                            </div>
                          </div>
                          {noBeds ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="shrink-0 border-brand-teal/30 text-brand-teal hover:bg-brand-teal/10"
                              onClick={() => {
                                setSelectedPG(pg);
                                useAppStore.getState().setCurrentView('OWNER_ROOMS');
                              }}
                            >
                              <BedDouble className="size-3.5 mr-1.5" /> Rooms &amp; Beds
                            </Button>
                          ) : published && !allFull ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="shrink-0 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                              onClick={() => copyPublicLink(pg)}
                            >
                              <Copy className="size-3.5 mr-1.5" /> Share Link
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      <Separator className="my-3" />
                      <button
                        onClick={() => setExpandedPG(isExpanded ? null : pg.id)}
                        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-brand-teal transition-colors w-full text-left"
                      >
                        {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                        <span>{isExpanded ? 'Hide' : 'Show'} Rooms Summary</span>
                        <span className="text-xs text-muted-foreground ml-auto">{pg.rooms?.length || 0} rooms</span>
                      </button>

                      <AnimatePresence>
                        {isExpanded && pg.rooms && pg.rooms.length > 0 && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-3 space-y-2">
                              {pg.rooms.map((room: { id: string; roomCode?: string; room_code?: string; roomType?: string; room_type?: string; floor: number; hasAC?: boolean; has_ac?: boolean; hasAttachedBath?: boolean; has_attached_bath?: boolean; beds?: { status: string }[] }) => {
                                const roomCode = room.roomCode || room.room_code || '—';
                                const roomType = room.roomType || room.room_type || '';
                                const hasAC = room.hasAC ?? room.has_ac ?? false;
                                const hasBath = room.hasAttachedBath ?? room.has_attached_bath ?? false;
                                const totalBeds = room.beds?.length || 0;
                                const occupiedBeds = room.beds?.filter(b => b.status === 'OCCUPIED').length || 0;
                                return (
                                  <div key={room.id} className="flex items-center justify-between p-2.5 bg-muted rounded-lg text-sm">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <Badge variant="outline" className="font-mono text-xs">{roomCode}</Badge>
                                      {roomType && <span className="text-muted-foreground">{roomType}</span>}
                                      <span className="text-muted-foreground">Floor {room.floor}</span>
                                      {hasAC && <span className="text-brand-teal text-xs">AC</span>}
                                      {hasBath && <span className="text-emerald-600 text-xs">Bath</span>}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <span className="text-muted-foreground">{occupiedBeds}/{totalBeds}</span>
                                      <BedDouble className="size-3 text-muted-foreground" />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={(v) => { if (!v) setEditPG(null); setEditOpen(v); }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit PG Property</DialogTitle>
          </DialogHeader>
          {pgFormContent(true, updateMutation)}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete PG Property</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This action cannot be undone. All rooms, beds, and associated data will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deleteTarget) deleteMutation.mutate(deleteTarget.id); }}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Trash2 className="size-4 mr-2" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
