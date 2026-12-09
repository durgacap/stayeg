'use client';

/**
 * OWNER_TENANT_DETAIL — the complete tenant profile page for owners.
 *
 * Data: GET /api/owner/tenant-profile?bookingId=<uuid> (Bearer, OWNER only)
 * Write actions reuse existing endpoints:
 *   - PUT  /api/tenants        {bookingId, status | notes | rentAmount+rentDueDay | newBedId}
 *   - DELETE /api/tenants?bookingId=
 *   - PUT  /api/rent-records   {id, status:'COMPLETED', method}
 *   - PUT  /api/complaints     {id, status, resolution}
 *   - GET  /api/rooms?pgId=    (move-bed options)
 */

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, ArrowLeft, ArrowRightLeft, BadgeCheck, BedDouble, Briefcase,
  CalendarDays, Check, Copy, FileImage, IndianRupee,
  Loader2, Mail, MessageSquare, Phone, ShieldAlert, ShieldCheck, ShieldQuestion,
  StickyNote, Trash2, User, Users, Wifi, X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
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
import dynamic from 'next/dynamic';
import { CalendarClock, MessageCircle } from 'lucide-react';

// Live chat with this tenant (lazy chunk)
const ChatThread = dynamic(() => import('@/components/stayease/chat/chat-thread'), { ssr: false });

/* ------------------------------------------------------------------ */
/* Types (matches the agreed /api/owner/tenant-profile contract)       */
/* ------------------------------------------------------------------ */

interface ComplaintItem {
  id: string; title: string; category?: string; priority?: string;
  status: string; createdAt?: string; resolution?: string;
}

interface ProfileData {
  booking: { id: string; status: string; checkInDate?: string };
  tenant: {
    id: string; name: string; email?: string; phone?: string; avatar?: string;
    gender?: string; occupation?: string; isVerified?: boolean; kycStatus?: string;
  };
  kyc?: {
    status?: string; documentType?: string; idNumberMasked?: string;
    panNumberMasked?: string; occupation?: string; guardianName?: string;
    permanentAddress?: string; submittedAt?: string;
    documents?: { aadhaarFront?: string | boolean; aadhaarBack?: string | boolean; selfie?: string | boolean };
  };
  room?: { id: string; roomCode: string; roomType: string; floor?: number };
  bed?: { id: string; bedNumber: number; price?: number; status?: string };
  rent?: {
    amount?: number; rentDueDay?: number; currentMonthStatus?: string;
    records?: { id: string; month: string; amount: number; status: string; dueDate?: string; paidDate?: string; method?: string }[];
  };
  complaints?: ComplaintItem[];
  followUp?: { date: string; note: string };
  notes?: { bookingNote?: string; tenantNotes?: string };
  wifi?: { wifiName?: string; wifiPassword?: string; wifiNotes?: string };
  pg?: { id: string; name: string; address?: string };
}

interface RoomWithBeds {
  id: string; roomCode: string; roomType: string; floor?: number;
  beds?: { id: string; bedNumber: number; status: string; price?: number }[];
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

const formatDate = (date?: string) =>
  date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Local 10-digit numbers get the 91 country code for wa.me links. */
const toWaNumber = (phone?: string): string => {
  let d = (phone || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  return d;
};

const statusBadgeClass = (status: string): string => {
  switch (status) {
    case 'ACTIVE': case 'CONFIRMED': return BADGE.green;
    case 'PENDING': return BADGE.amber;
    default: return BADGE.gray;
  }
};

const rentBadgeClass = (status?: string): string => {
  switch (status) {
    case 'COMPLETED': return BADGE.green;
    case 'PAID': return BADGE.green;
    case 'OVERDUE': return BADGE.red;
    case 'PENDING': return BADGE.amber;
    default: return BADGE.gray;
  }
};

const kycBadgeClass = (status?: string): string => {
  switch (status) {
    case 'VERIFIED': return BADGE.green;
    case 'PENDING': return BADGE.amber;
    case 'REJECTED': return BADGE.red;
    default: return BADGE.gray;
  }
};

const priorityBadgeClass = (priority?: string): string => {
  switch (priority) {
    case 'URGENT': case 'HIGH': return BADGE.red;
    case 'MEDIUM': return BADGE.amber;
    default: return BADGE.gray;
  }
};

const isDocUrl = (v?: string | boolean): v is string =>
  typeof v === 'string' && v.trim().length > 0;

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function TenantDetail() {
  const { selectedTenantId: bookingId, goBack, setCurrentView, currentUser } = useAppStore();
  const queryClient = useQueryClient();

  /* ---------------- profile query ---------------- */
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-tenant-profile', bookingId],
    queryFn: async () => {
      const res = await authFetch(`/api/owner/tenant-profile?bookingId=${bookingId}`);
      if (!res.ok) throw new Error('Failed to load tenant profile');
      const json = await res.json();
      if (!json?.success || !json?.data) throw new Error('Tenant profile not found');
      return json.data as ProfileData;
    },
    enabled: !!bookingId,
    staleTime: 15_000,
    retry: 1,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['owner-tenant-profile'] });
    queryClient.invalidateQueries({ queryKey: ['owner-tenants'] });
    queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
  };

  /* ---------------- move-bed dialog ---------------- */
  const [moveOpen, setMoveOpen] = useState(false);
  const [newBedId, setNewBedId] = useState('');
  const pgId = data?.pg?.id;
  const { data: rooms, isLoading: roomsLoading } = useQuery({
    queryKey: ['owner-rooms-move', pgId],
    queryFn: async () => {
      const res = await authFetch(`/api/rooms?pgId=${pgId}`);
      if (!res.ok) throw new Error('Failed to load rooms');
      return res.json() as Promise<RoomWithBeds[]>;
    },
    enabled: !!pgId && moveOpen,
  });
  const roomList: RoomWithBeds[] = Array.isArray(rooms) ? rooms : [];

  /* ---------------- edit rent dialog ---------------- */
  const [rentOpen, setRentOpen] = useState(false);
  const [rentForm, setRentForm] = useState({ rentAmount: '', rentDueDay: '5' });

  /* ---------------- mark-paid dialog ---------------- */
  const [paidRecord, setPaidRecord] = useState<{ id: string; month: string; amount: number } | null>(null);
  const [paidMethod, setPaidMethod] = useState('CASH');

  /* ---------------- notes dialog ---------------- */
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  /* ---------------- follow-up dialog ---------------- */
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpForm, setFollowUpForm] = useState({ date: '', note: '' });

  /* ---------------- complaint dialog ---------------- */
  const [complaintTarget, setComplaintTarget] = useState<ComplaintItem | null>(null);
  const [complaintForm, setComplaintForm] = useState({ status: 'RESOLVED', resolution: '' });

  /* ---------------- KYC lightbox ---------------- */
  const [lightbox, setLightbox] = useState<{ label: string; url: string } | null>(null);

  /* ---------------- decline / remove confirm ---------------- */
  const [declineOpen, setDeclineOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  /* ---------------- mutations ---------------- */
  const statusMutation = useMutation({
    mutationFn: async (status: 'ACTIVE' | 'CANCELLED') => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, status }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to update'); }
      return res.json();
    },
    onSuccess: (_d, status) => {
      invalidateAll();
      toast.success(status === 'ACTIVE' ? 'Tenant approved' : 'Request declined — bed freed');
      setDeclineOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const moveMutation = useMutation({
    mutationFn: async (targetBedId: string) => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, newBedId: targetBedId }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to move bed'); }
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Tenant moved to the new bed'); setMoveOpen(false); setNewBedId(''); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rentMutation = useMutation({
    mutationFn: async ({ rentAmount, rentDueDay }: { rentAmount: number; rentDueDay: number }) => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, rentAmount, rentDueDay }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to update rent'); }
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Rent details saved'); setRentOpen(false); },
    onError: (e: Error) => toast.error(e.message),
  });

  const notesMutation = useMutation({
    mutationFn: async (notes: string) => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, notes }),
      });
      if (!res.ok) throw new Error('Failed to save notes');
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Notes saved'); setNotesOpen(false); },
    onError: () => toast.error('Failed to save notes'),
  });

  const followUpMutation = useMutation({
    mutationFn: async ({ followUpDate, followUpNote }: { followUpDate: string; followUpNote: string }) => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, followUpDate, followUpNote }),
      });
      if (!res.ok) throw new Error('Failed to save follow-up');
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Follow-up saved'); setFollowUpOpen(false); },
    onError: () => toast.error('Failed to save follow-up'),
  });

  const markPaidMutation = useMutation({
    mutationFn: async ({ recordId, method }: { recordId: string; method: string }) => {
      const res = await authFetch('/api/rent-records', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: recordId, status: 'COMPLETED', method }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to mark paid'); }
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Rent marked as paid'); setPaidRecord(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const complaintMutation = useMutation({
    mutationFn: async ({ id, status, resolution }: { id: string; status: string; resolution: string }) => {
      const res = await authFetch('/api/complaints', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, resolution }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to update complaint'); }
      return res.json();
    },
    onSuccess: () => { invalidateAll(); toast.success('Complaint updated'); setComplaintTarget(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch(`/api/tenants?bookingId=${bookingId}`, { method: 'DELETE' });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || 'Failed to remove tenant'); }
      return res.json();
    },
    onSuccess: () => {
      invalidateAll();
      toast.success('Tenant removed and bed freed');
      setRemoveOpen(false);
      goBack();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /* ---------------- derived ---------------- */
  const rentRecords = useMemo(() => {
    const list = data?.rent?.records ? [...data.rent.records] : [];
    list.sort((a, b) => (a.month < b.month ? 1 : -1)); // newest first
    return list.slice(0, 12);
  }, [data]);

  const copyPassword = () => {
    const pw = data?.wifi?.wifiPassword || '';
    if (!pw) return;
    navigator.clipboard.writeText(pw).then(() => toast.success('WiFi password copied')).catch(() => toast.error('Could not copy'));
  };

  /* ---------------- empty state (no tenant selected) ---------------- */
  if (!bookingId) {
    return (
      <div className="p-4">
        <div className="max-w-3xl mx-auto">
          <Card className="border-dashed">
            <CardContent className="p-12 text-center">
              <Users className="size-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-foreground">No tenant selected</h2>
              <p className="text-sm text-muted-foreground mt-1 mb-5">Open a tenant from your Tenants list to see their full profile.</p>
              <Button className="bg-gradient-to-r from-brand-deep to-brand-teal text-white" onClick={() => setCurrentView('OWNER_TENANTS')}>
                <Users className="size-4 mr-2" /> Go to Tenants
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  /* ---------------- loading skeleton ---------------- */
  if (isLoading) {
    return (
      <div className="p-4">
        <div className="max-w-3xl mx-auto space-y-4" aria-busy="true">
          <div className="flex items-center gap-3 py-2">
            <Skeleton className="size-10 rounded-lg" />
            <Skeleton className="size-12 rounded-full" />
            <div className="space-y-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-3 w-24" /></div>
          </div>
          <Skeleton className="h-28 rounded-xl" />
          <div className="grid sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- error state ---------------- */
  if (isError || !data) {
    return (
      <div className="p-4">
        <div className="max-w-3xl mx-auto">
          <Card className="border-dashed border-destructive/40">
            <CardContent className="p-12 text-center">
              <AlertTriangle className="size-12 text-destructive/60 mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-foreground">Couldn&apos;t load this tenant</h2>
              <p className="text-sm text-muted-foreground mt-1 mb-5">A temporary network or server issue interrupted this page.</p>
              <div className="flex gap-2 justify-center">
                <Button variant="outline" onClick={() => goBack()}>Back</Button>
                <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const tenant = data.tenant || { id: '', name: 'Unknown' };
  const bookingStatus = data.booking?.status || 'PENDING';
  const isPending = bookingStatus === 'PENDING';
  const waNumber = toWaNumber(tenant.phone);
  const waGreeting = encodeURIComponent(`Hi ${tenant.name}, greetings from ${data.pg?.name || 'our PG'}!`);
  const kyc = data.kyc;
  const kycDocs = [
    { label: 'Aadhaar front', value: kyc?.documents?.aadhaarFront },
    { label: 'Aadhaar back', value: kyc?.documents?.aadhaarBack },
    { label: 'Selfie', value: kyc?.documents?.selfie },
  ];

  return (
    <div className="p-4">
      <div className="max-w-3xl mx-auto space-y-4">

        {/* ── Header row (sticky) ── */}
        <div className="sticky top-0 z-20 -mx-4 px-4 py-3 bg-background/95 backdrop-blur border-b border-border/60 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => goBack()} aria-label="Go back">
            <ArrowLeft className="size-5" />
          </Button>
          <Avatar className="size-11 shrink-0">
            {tenant.avatar ? <AvatarImage src={tenant.avatar} alt={tenant.name} /> : null}
            <AvatarFallback className="bg-brand-teal/15 text-brand-teal font-semibold">{(tenant.name || '?').charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-foreground truncate">{tenant.name}</h1>
              {tenant.isVerified && <BadgeCheck className="size-4 text-emerald-600 shrink-0" aria-label="Verified user" />}
              <Badge className={statusBadgeClass(bookingStatus)}>{bookingStatus === 'PENDING' ? 'AWAITING APPROVAL' : bookingStatus}</Badge>
            </div>
            <p className="text-xs text-muted-foreground truncate">{data.pg?.name || '—'}{data.room?.roomCode ? ` · Room ${data.room.roomCode}` : ''}</p>
          </div>
        </div>

        {/* ── Pending approval card ── */}
        {isPending && (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <ShieldQuestion className="size-5 text-amber-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">This tenant is waiting for your approval</p>
                  <p className="text-xs text-amber-800/80">Approve to confirm their bed, or decline to free it.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate('ACTIVE')}
                >
                  {statusMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
                  Approve
                </Button>
                <Button variant="outline" className="border-rose-300 text-rose-700 hover:bg-rose-50" onClick={() => setDeclineOpen(true)}>
                  <X className="size-4 mr-2" /> Decline
                </Button>
                {tenant.phone && (
                  <>
                    <a href={`tel:${tenant.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50">
                      <Phone className="size-3.5" /> Call
                    </a>
                    <a
                      href={`https://wa.me/${waNumber}?text=${waGreeting}`}
                      target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-green-300 bg-green-100 px-3 py-2 text-xs font-medium text-green-800 hover:bg-green-200"
                    >
                      <MessageSquare className="size-3.5" /> WhatsApp
                    </a>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Info card grid ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          {/* Contact */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-teal/10"><Phone className="size-3.5 text-brand-teal" /></span>
                Contact
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Phone</span>
                  {tenant.phone ? (
                    <a href={`tel:${tenant.phone}`} className="font-medium text-foreground hover:underline">{tenant.phone}</a>
                  ) : <span className="font-medium">Not provided</span>}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1"><Mail className="size-3" /> Email</span>
                  {tenant.email ? (
                    <span className="font-medium truncate max-w-[60%]" title={tenant.email}>{tenant.email}</span>
                  ) : <span className="font-medium">Not provided</span>}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1"><Briefcase className="size-3" /> Occupation</span>
                  <span className="font-medium">{tenant.occupation || 'Not provided'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1"><User className="size-3" /> Gender</span>
                  <span className="font-medium">{tenant.gender || 'Not provided'}</span>
                </div>
              </div>
              {tenant.phone && (
                <a
                  href={`https://wa.me/${waNumber}?text=${waGreeting}`}
                  target="_blank" rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700 transition-colors"
                >
                  <MessageSquare className="size-4" /> WhatsApp this tenant
                </a>
              )}
            </CardContent>
          </Card>

          {/* Room & Bed */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-teal/10"><BedDouble className="size-3.5 text-brand-teal" /></span>
                Room &amp; Bed
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Room</span>
                  <span className="font-medium">{data.room?.roomCode ? `${data.room.roomCode} (${data.room.roomType || '—'})` : 'Not assigned'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Floor</span>
                  <span className="font-medium">{data.room?.floor != null ? `Floor ${data.room.floor}` : '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Bed</span>
                  <span className="font-medium">{data.bed?.bedNumber != null ? `Bed #${data.bed.bedNumber}` : '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Bed price / month</span>
                  <span className="font-medium">{typeof data.bed?.price === 'number' ? formatCurrency(data.bed.price) : 'Not set'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Bed status</span>
                  <Badge className={data.bed?.status === 'OCCUPIED' ? BADGE.green : BADGE.gray}>{data.bed?.status || '—'}</Badge>
                </div>
              </div>
              <Button variant="outline" className="w-full" disabled={isPending || !data.pg?.id} onClick={() => { setNewBedId(''); setMoveOpen(true); }}>
                <ArrowRightLeft className="size-4 mr-2" /> Move bed
              </Button>
            </CardContent>
          </Card>

          {/* Rent */}
          <Card className="sm:col-span-2">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-amber-100"><IndianRupee className="size-3.5 text-amber-600" /></span>
                  Rent
                </h2>
                <Button variant="outline" size="sm" onClick={() => {
                  setRentForm({
                    rentAmount: typeof data.rent?.amount === 'number' ? String(data.rent.amount) : '',
                    rentDueDay: String(data.rent?.rentDueDay || 5),
                  });
                  setRentOpen(true);
                }}>
                  <StickyNote className="size-3.5 mr-1.5" /> Edit rent
                </Button>
              </div>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <div>
                  <p className="text-2xl font-bold text-foreground">{typeof data.rent?.amount === 'number' ? formatCurrency(data.rent.amount) : 'Not set'}<span className="text-sm font-medium text-muted-foreground">/month</span></p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><CalendarDays className="size-3" /> Due day: {data.rent?.rentDueDay || '—'} of every month</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">This month:</span>
                  <Badge className={rentBadgeClass(data.rent?.currentMonthStatus)}>{data.rent?.currentMonthStatus || 'NO RECORD'}</Badge>
                </div>
              </div>
              {rentRecords.length > 0 ? (
                <div className="max-h-64 overflow-y-auto rounded-lg border border-border/60 [scrollbar-width:thin]">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted/80 backdrop-blur text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Month</th>
                        <th className="px-3 py-2 font-medium">Amount</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Paid on / method</th>
                        <th className="px-3 py-2 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {rentRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-muted/40">
                          <td className="px-3 py-2 font-medium text-foreground">{rec.month}</td>
                          <td className="px-3 py-2">{formatCurrency(rec.amount)}</td>
                          <td className="px-3 py-2"><Badge className={`${rentBadgeClass(rec.status)} text-[10px] px-1.5 py-0`}>{rec.status}</Badge></td>
                          <td className="px-3 py-2 text-xs text-muted-foreground">
                            {(rec.status === 'PAID' || rec.status === 'COMPLETED') ? `${formatDate(rec.paidDate)}${rec.method ? ` · ${rec.method}` : ''}` : rec.dueDate ? `Due ${formatDate(rec.dueDate)}` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {(rec.status === 'PENDING' || rec.status === 'OVERDUE') && (
                              <Button
                                size="sm" variant="outline"
                                className="h-7 border-emerald-300 text-emerald-700 hover:bg-emerald-50 px-2 text-xs"
                                onClick={() => { setPaidMethod('CASH'); setPaidRecord({ id: rec.id, month: rec.month, amount: rec.amount }); }}
                              >
                                <Check className="size-3 mr-1" /> Mark paid
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No rent history yet for this tenant.</p>
              )}
            </CardContent>
          </Card>

          {/* KYC / Aadhaar */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-teal/10"><ShieldCheck className="size-3.5 text-brand-teal" /></span>
                Aadhaar / KYC
              </h2>
              <div className="flex items-center gap-2">
                <Badge className={kycBadgeClass(kyc?.status)}>
                  {kyc?.status === 'VERIFIED' && <ShieldCheck className="size-3" />}
                  {kyc?.status === 'REJECTED' && <ShieldAlert className="size-3" />}
                  {kyc?.status === 'PENDING' && <ShieldQuestion className="size-3" />}
                  {kyc?.status || 'NOT_STARTED'}
                </Badge>
                {kyc?.documentType && <span className="text-xs text-muted-foreground">Doc: {kyc.documentType}</span>}
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">ID number</span>
                  <span className="font-medium">{kyc?.idNumberMasked || 'Not provided'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">PAN</span>
                  <span className="font-medium">{kyc?.panNumberMasked || 'Not provided'}</span>
                </div>
                {kyc?.occupation && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Occupation</span><span className="font-medium">{kyc.occupation}</span>
                  </div>
                )}
                {kyc?.guardianName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Guardian</span><span className="font-medium">{kyc.guardianName}</span>
                  </div>
                )}
                {kyc?.permanentAddress && (
                  <div>
                    <span className="text-muted-foreground text-xs">Permanent address</span>
                    <p className="font-medium text-sm mt-0.5">{kyc.permanentAddress}</p>
                  </div>
                )}
              </div>
              {kycDocs.some((d) => !!d.value) && (
                <div className="flex items-center gap-3 pt-1">
                  {kycDocs.map((doc) => {
                    const url = doc.value;
                    if (!isDocUrl(url)) {
                      return doc.value ? (
                        <Badge key={doc.label} variant="outline" className={BADGE.green}>{doc.label}: uploaded</Badge>
                      ) : null;
                    }
                    return (
                      <button
                        key={doc.label}
                        type="button"
                        className="group relative"
                        onClick={() => setLightbox({ label: doc.label, url })}
                        title={`View ${doc.label}`}
                      >
                        <img
                          src={url}
                          alt={doc.label}
                          className="size-16 rounded-lg object-cover border border-border group-hover:border-brand-teal transition-colors"
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/0 group-hover:bg-black/30 transition-colors">
                          <FileImage className="size-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                        <span className="block text-[10px] text-muted-foreground mt-1 text-center truncate w-16">{doc.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {kyc?.submittedAt && <p className="text-xs text-muted-foreground">Submitted on {formatDate(kyc.submittedAt)}</p>}
            </CardContent>
          </Card>

          {/* WiFi */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-teal/10"><Wifi className="size-3.5 text-brand-teal" /></span>
                WiFi
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Network name</span>
                  <span className="font-medium">{data.wifi?.wifiName || 'Not set'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Password</span>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="font-medium truncate">{data.wifi?.wifiPassword || 'Not set'}</span>
                    {data.wifi?.wifiPassword && (
                      <button
                        type="button"
                        onClick={copyPassword}
                        className="p-1.5 rounded-md border border-border hover:bg-muted transition-colors shrink-0"
                        title="Copy WiFi password"
                        aria-label="Copy WiFi password"
                      >
                        <Copy className="size-3.5 text-muted-foreground" />
                      </button>
                    )}
                  </span>
                </div>
                {data.wifi?.wifiNotes && (
                  <div>
                    <span className="text-muted-foreground text-xs">Notes</span>
                    <p className="text-sm mt-0.5">{data.wifi.wifiNotes}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Follow-up reminder */}
          <Card className="sm:col-span-2">
            <CardContent className="p-4 flex items-center gap-3 flex-wrap">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                data.followUp?.date && data.followUp.date <= new Date().toISOString().slice(0, 10)
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-muted text-muted-foreground'
              }`}>
                <CalendarClock className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                  {data.followUp?.date
                    ? <>Next follow-up: <span className={data.followUp.date <= new Date().toISOString().slice(0, 10) ? 'text-amber-700' : ''}>{formatDate(data.followUp.date)}</span></>
                    : 'No follow-up scheduled'}
                </p>
                <p className="text-xs text-muted-foreground truncate">{data.followUp?.note || 'Remind yourself about rent talks, document collection or a room check.'}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => { setFollowUpForm({ date: data.followUp?.date || '', note: data.followUp?.note || '' }); setFollowUpOpen(true); }}
              >
                <CalendarClock className="size-3.5 mr-1" /> {data.followUp?.date ? 'Change' : 'Set follow-up'}
              </Button>
            </CardContent>
          </Card>

          {/* Live chat with this tenant */}
          {data.tenant?.id && (
            <Card className="sm:col-span-2 overflow-hidden">
              <CardContent className="p-4 pb-0">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-brand-teal/10"><MessageCircle className="size-3.5 text-brand-teal" /></span>
                  Chat with {data.tenant.name || 'tenant'}
                  <span className="text-[10px] font-normal text-muted-foreground ml-auto hidden sm:flex items-center gap-1">
                    <span className="relative flex size-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
                    </span>
                    live · the tenant sees this in their app
                  </span>
                </h2>
              </CardContent>
              <div className="px-4 pb-4">
                <ChatThread
                  selfId={currentUser?.id || ''}
                  otherUserId={data.tenant.id}
                  otherName={data.tenant.name || 'Tenant'}
                  otherSub={data.pg?.name}
                  otherPhone={data.tenant.phone || null}
                  className="h-[380px]"
                />
              </div>
            </Card>
          )}

          {/* Complaints */}
          <Card className="sm:col-span-2">
            <CardContent className="p-4 space-y-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-rose-100"><AlertTriangle className="size-3.5 text-rose-600" /></span>
                Complaints
                {data.complaints && data.complaints.length > 0 && (
                  <Badge variant="outline" className="text-muted-foreground">{data.complaints.length}</Badge>
                )}
              </h2>
              {data.complaints && data.complaints.length > 0 ? (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1 [scrollbar-width:thin]">
                  {data.complaints.map((c) => (
                    <div key={c.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border/60 bg-muted/30">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-foreground">{c.title}</p>
                          {c.priority && <Badge className={`${priorityBadgeClass(c.priority)} text-[10px] px-1.5 py-0`}>{c.priority}</Badge>}
                          <Badge className={`${rentBadgeClass(c.status === 'OPEN' || c.status === 'IN_PROGRESS' ? 'PENDING' : 'PAID')} text-[10px] px-1.5 py-0`}>{c.status}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {[c.category, formatDate(c.createdAt)].filter(Boolean).join(' · ')}
                        </p>
                        {c.resolution && <p className="text-xs text-muted-foreground mt-1">Resolution: {c.resolution}</p>}
                      </div>
                      {(c.status === 'OPEN' || c.status === 'IN_PROGRESS') && (
                        <Button
                          size="sm" variant="outline"
                          className="h-7 px-2 text-xs shrink-0"
                          onClick={() => { setComplaintForm({ status: 'RESOLVED', resolution: c.resolution || '' }); setComplaintTarget(c); }}
                        >
                          Update
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No complaints from this tenant. All good.</p>
              )}
            </CardContent>
          </Card>

          {/* Notes */}
          <Card className="sm:col-span-2">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-amber-100"><StickyNote className="size-3.5 text-amber-600" /></span>
                  Notes
                </h2>
                <Button variant="outline" size="sm" onClick={() => { setNotesDraft(data.notes?.bookingNote || ''); setNotesOpen(true); }}>
                  <StickyNote className="size-3.5 mr-1.5" /> Edit notes
                </Button>
              </div>
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {data.notes?.bookingNote || 'No notes yet. Tap "Edit notes" to remember something about this tenant.'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* ── Danger zone ── */}
        <Card className="border-rose-200">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Remove tenant</p>
              <p className="text-xs text-muted-foreground mt-0.5">Cancels the booking and frees the bed. Use only when the tenant has moved out.</p>
            </div>
            <Button variant="outline" className="border-rose-300 text-rose-700 hover:bg-rose-50 shrink-0" onClick={() => setRemoveOpen(true)}>
              <Trash2 className="size-4 mr-2" /> Remove tenant
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* ── Move bed dialog ── */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Move to another bed</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            {roomsLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
            ) : roomList.length === 0 ? (
              <p className="text-sm text-muted-foreground">No rooms found for this PG.</p>
            ) : (
              roomList.map((room) => {
                const beds = (room.beds || []).filter((b) => b.status === 'AVAILABLE');
                return (
                  <div key={room.id} className="rounded-lg border border-border/60 p-3">
                    <p className="text-sm font-medium text-foreground">
                      Room {room.roomCode} <span className="text-xs text-muted-foreground">({room.roomType}{room.floor != null ? ` · F${room.floor}` : ''})</span>
                    </p>
                    {beds.length > 0 ? (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {beds.map((bed) => (
                          <button
                            key={bed.id}
                            type="button"
                            onClick={() => setNewBedId(bed.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              newBedId === bed.id
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                : 'border-border text-foreground hover:border-emerald-300 hover:bg-emerald-50/50'
                            }`}
                          >
                            Bed #{bed.bedNumber}{typeof bed.price === 'number' ? ` · ${formatCurrency(bed.price)}` : ''}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1.5">No available beds in this room</p>
                    )}
                  </div>
                );
              })
            )}
            <Button
              className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"
              disabled={!newBedId || moveMutation.isPending}
              onClick={() => moveMutation.mutate(newBedId)}
            >
              {moveMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ArrowRightLeft className="size-4 mr-2" />}
              Move tenant
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Edit rent dialog ── */}
      <Dialog open={rentOpen} onOpenChange={setRentOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit rent</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="tenant-rent-amount">Monthly rent (₹)</Label>
              <Input
                id="tenant-rent-amount" type="number" inputMode="numeric"
                placeholder="8000" value={rentForm.rentAmount}
                onChange={(e) => setRentForm((p) => ({ ...p, rentAmount: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Rent due day</Label>
              <Select value={rentForm.rentDueDay} onValueChange={(v) => setRentForm((p) => ({ ...p, rentDueDay: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <SelectItem key={d} value={String(d)}>{d}th of month</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"
              disabled={rentMutation.isPending || !rentForm.rentAmount}
              onClick={() => rentMutation.mutate({ rentAmount: Number(rentForm.rentAmount), rentDueDay: Number(rentForm.rentDueDay) || 5 })}
            >
              {rentMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
              Save rent
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Mark rent paid dialog ── */}
      <Dialog open={!!paidRecord} onOpenChange={(v) => { if (!v) setPaidRecord(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Mark rent as paid</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            {paidRecord && (
              <p className="text-sm text-muted-foreground">
                {paidRecord.month} · <span className="font-medium text-foreground">{formatCurrency(paidRecord.amount)}</span>
              </p>
            )}
            <div className="space-y-2">
              <Label>Payment method</Label>
              <Select value={paidMethod} onValueChange={setPaidMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="UPI">UPI</SelectItem>
                  <SelectItem value="BANK">Bank transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={markPaidMutation.isPending}
              onClick={() => paidRecord && markPaidMutation.mutate({ recordId: paidRecord.id, method: paidMethod })}
            >
              {markPaidMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
              Confirm payment
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Follow-up dialog ── */}
      <Dialog open={followUpOpen} onOpenChange={setFollowUpOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Set follow-up reminder</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input
                type="date"
                value={followUpForm.date}
                onChange={(e) => setFollowUpForm((p) => ({ ...p, date: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>What to discuss (optional)</Label>
              <Textarea
                rows={3}
                placeholder="e.g. Collect Aadhaar copy, discuss rent revision, check the geyser fix"
                value={followUpForm.note}
                onChange={(e) => setFollowUpForm((p) => ({ ...p, note: e.target.value }))}
              />
            </div>
            <div className="flex gap-2">
              {data.followUp?.date && (
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={followUpMutation.isPending}
                  onClick={() => followUpMutation.mutate({ followUpDate: '', followUpNote: '' })}
                >
                  Clear
                </Button>
              )}
              <Button
                className="flex-1 bg-gradient-to-r from-brand-deep to-brand-teal text-white"
                disabled={!followUpForm.date || followUpMutation.isPending}
                onClick={() => followUpMutation.mutate({ followUpDate: followUpForm.date, followUpNote: followUpForm.note })}
              >
                {followUpMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <CalendarClock className="size-4 mr-2" />}
                Save follow-up
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Notes dialog ── */}
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Tenant notes</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <Textarea
              rows={4}
              placeholder="Preferences, payment behaviour, background..."
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
            />
            <Button
              className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"
              disabled={notesMutation.isPending}
              onClick={() => notesMutation.mutate(notesDraft)}
            >
              {notesMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <StickyNote className="size-4 mr-2" />}
              Save notes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Complaint update dialog ── */}
      <Dialog open={!!complaintTarget} onOpenChange={(v) => { if (!v) setComplaintTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Update complaint</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            {complaintTarget && <p className="text-sm font-medium text-foreground">{complaintTarget.title}</p>}
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={complaintForm.status} onValueChange={(v) => setComplaintForm((p) => ({ ...p, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPEN">Open</SelectItem>
                  <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                  <SelectItem value="RESOLVED">Resolved</SelectItem>
                  <SelectItem value="CLOSED">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="complaint-resolution">Resolution (what was done)</Label>
              <Textarea
                id="complaint-resolution" rows={3}
                placeholder="e.g. Replaced the geyser coil on 12 May"
                value={complaintForm.resolution}
                onChange={(e) => setComplaintForm((p) => ({ ...p, resolution: e.target.value }))}
              />
            </div>
            <Button
              className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white"
              disabled={complaintMutation.isPending}
              onClick={() => complaintTarget && complaintMutation.mutate({ id: complaintTarget.id, status: complaintForm.status, resolution: complaintForm.resolution })}
            >
              {complaintMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}
              Save update
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── KYC document lightbox ── */}
      <Dialog open={!!lightbox} onOpenChange={(v) => { if (!v) setLightbox(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{lightbox?.label}</DialogTitle></DialogHeader>
          {lightbox && (
            <img src={lightbox.url} alt={lightbox.label} className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>

      {/* ── Decline confirm ── */}
      <AlertDialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Decline this request?</AlertDialogTitle>
            <AlertDialogDescription>
              {tenant.name}&apos;s onboarding request will be cancelled and the bed freed. You can always approve a new request later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => statusMutation.mutate('CANCELLED')}>
              Decline
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Remove tenant confirm ── */}
      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this tenant?</AlertDialogTitle>
            <AlertDialogDescription>
              {tenant.name}&apos;s booking will be cancelled and the bed freed. Rent history stays in your records. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white" onClick={() => removeMutation.mutate()}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default TenantDetail;
