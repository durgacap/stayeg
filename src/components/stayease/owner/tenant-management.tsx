'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import dynamic from 'next/dynamic';
import {
  Search, Users, Phone, BedDouble, Plus, Trash2, X, Check,
  Loader2, MessageSquare, ArrowRightLeft, StickyNote, Filter, UserPlus,
  ChevronRight, Mail, CalendarDays, ShieldCheck, ShieldAlert,
  ShieldQuestion, IndianRupee, BadgeCheck, Clock, MessageCircle,
  ArrowUp, ArrowDown, CalendarClock,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
import { Separator } from '@/components/ui/separator';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { BADGE, TEXT_COLOR } from '@/lib/constants';
import TenantProfilePopup, { type TenantPopupAction, type TenantRow } from '@/components/stayease/owner/tenant-profile-popup';

// Owner↔tenant live chat thread (lazy chunk)
const ChatThread = dynamic(() => import('@/components/stayease/chat/chat-thread'), { ssr: false });

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Flat contract returned by GET /api/tenants
interface TenantRecord {
  id: string;
  bookingId: string;
  booking_id: string;
  pgId: string;
  pgName?: string;
  roomId?: string;
  roomCode?: string;
  roomType?: string;
  floor?: number;
  bedId?: string;
  bedNumber?: number;
  rentAmount?: number;
  rentOverridden?: boolean;
  rentDueDay: number;
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  gender?: string;
  checkInDate?: string;
  joinedAt?: string;
  status: string;
  advancePaid?: number;
  kycStatus: string;
  hasAadhaar?: boolean;
  notes?: string;
  currentMonthRentStatus?: string;
  rentRecords?: { id: string; month: string; amount: number; status: string; paidDate?: string; method?: string }[];
  followUpDate?: string;
  followUpNote?: string;
}

interface PGData { id: string; name: string; rooms?: { id: string; roomCode: string; roomType: string; floor?: number; beds?: { id: string; bedNumber: number; status: string }[] }[] }

interface KycDetail {
  userId: string;
  name?: string;
  phone?: string;
  email?: string;
  status: string;
  idNumberMasked?: string | null;
  panMasked?: string | null;
  documentType?: string | null;
  occupation?: string | null;
  permanentAddress?: string | null;
  guardianName?: string | null;
  documents?: { aadhaarFront?: boolean; aadhaarBack?: boolean; selfie?: boolean };
  updatedAt?: string | null;
}

const emptyForm = {
  name: '', phone: '', email: '', gender: '', aadhaar: '',
  rentAmount: '', rentDueDay: '5', pgId: '', roomId: '', bedId: '', notes: '',
};

export default function TenantManagement() {
  const { showToast, currentUser, setSelectedTenantId, setCurrentView } = useAppStore();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPG, setFilterPG] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedTenant, setSelectedTenant] = useState<TenantRecord | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rentOpen, setRentOpen] = useState(false);
  const [kycOpen, setKycOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [sortKey, setSortKey] = useState<'name' | 'pgName' | 'rentAmount' | 'status' | 'followUpDate' | 'joinedAt'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [tenantNote, setTenantNote] = useState('');
  const [rentForm, setRentForm] = useState({ rentAmount: '', rentDueDay: '5' });
  const [kycDetail, setKycDetail] = useState<KycDetail | null>(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTenant, setProfileTenant] = useState<TenantRow | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [moveTarget, setMoveTarget] = useState({ roomId: '', bedId: '' });

  const ownerId = currentUser?.id;

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-tenants', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to load PGs');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
  });
  // Array guard: a non-array payload (e.g. an error object) previously leaked
  // into .find()/.filter() and hard-crashed the whole Tenants view.
  const pgList: PGData[] = Array.isArray(pgs) ? pgs : [];

  const { data: tenants, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-tenants', ownerId, filterPG, filterStatus],
    queryFn: async () => {
      const params = new URLSearchParams({ ownerId: ownerId! });
      if (filterPG !== 'all') params.set('pgId', filterPG);
      // 'ALL' returns ACTIVE + CONFIRMED + PENDING; KYC filter is client-side
      if (filterStatus === 'active') params.set('status', 'ACTIVE');
      else if (filterStatus === 'approvals') params.set('status', 'PENDING');
      else params.set('status', 'ALL');
      const res = await authFetch(`/api/tenants?${params}`);
      if (!res.ok) throw new Error('Failed to load tenants');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
    staleTime: 30_000,
  });
  const tenantList: TenantRecord[] = Array.isArray(tenants) ? tenants : [];

  const filteredTenants = useMemo(() => {
    let list = tenantList;
    if (filterStatus === 'kyc') list = list.filter(t => t.kycStatus !== 'VERIFIED');
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((t: TenantRecord) =>
      (t.name || '').toLowerCase().includes(q) || (t.phone || '').includes(q) || (t.email || '').toLowerCase().includes(q)
    );
  }, [tenantList, searchQuery, filterStatus]);

  const sortedTenants = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const val = (t: TenantRecord): string | number => {
      switch (sortKey) {
        case 'rentAmount': return typeof t.rentAmount === 'number' ? t.rentAmount : -1;
        case 'followUpDate': return String(t.followUpDate || '9999-12-31');
        case 'joinedAt': return String(t.joinedAt || t.checkInDate || '');
        case 'pgName': return String(t.pgName || '');
        case 'status': return String(t.status || '');
        default: return String(t.name || '').toLowerCase();
      }
    };
    return [...filteredTenants].sort((a, b) => {
      const av = val(a); const bv = val(b);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }, [filteredTenants, sortKey, sortDir]);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };

  const followUpChip = (t: TenantRecord) => {
    if (!t.followUpDate) return null;
    const due = t.followUpDate <= new Date().toISOString().slice(0, 10);
    return (
      <Badge variant="outline" className={`gap-1 whitespace-nowrap ${due ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-border text-muted-foreground'}`} title={t.followUpNote || undefined}>
        <CalendarClock className="size-3" />{formatDate(t.followUpDate)}
      </Badge>
    );
  };

  const pendingCount = useMemo(() => tenantList.filter(t => t.status === 'PENDING').length, [tenantList]);
  const kycPendingCount = useMemo(() => tenantList.filter(t => t.kycStatus !== 'VERIFIED').length, [tenantList]);

  const selectedPG = pgList.find(p => p.id === form.pgId);
  const roomsInPG = selectedPG?.rooms || [];
  const selectedRoom = roomsInPG.find(r => r.id === form.roomId);
  const bedsInRoom = selectedRoom?.beds?.filter(b => b.status === 'AVAILABLE') || [];

  const invalidateTenants = () => {
    queryClient.invalidateQueries({ queryKey: ['owner-tenants'] });
    queryClient.invalidateQueries({ queryKey: ['owner-analytics'] });
  };

  const createMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      // Step 1: Try to find an existing user by email or phone
      let userId = '';

      if (data.email) {
        const lookupRes = await authFetch(`/api/auth?email=${encodeURIComponent(data.email)}`);
        if (lookupRes.ok) {
          const lookupData = await lookupRes.json();
          if (lookupData.user) userId = lookupData.user.id;
        }
      }

      if (!userId && data.phone) {
        const lookupRes = await authFetch(`/api/auth?phone=${encodeURIComponent(data.phone)}`);
        if (lookupRes.ok) {
          const lookupData = await lookupRes.json();
          if (lookupData.user) userId = lookupData.user.id;
        }
      }

      // Step 2: If no existing user found, create a new one
      if (!userId && (data.name || data.phone || data.email)) {
        const createRes = await authFetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: data.name,
            email: data.email || undefined,
            phone: data.phone,
            role: 'TENANT',
            gender: data.gender || undefined,
          }),
        });
        if (!createRes.ok) {
          const err = await createRes.json();
          throw new Error(err.error || 'Failed to create user');
        }
        const createData = await createRes.json();
        userId = createData.user.id;
      }

      if (!userId) throw new Error('Could not determine tenant user. Please provide a name and phone.');

      // Step 3: Create the booking with rent config + notes + Aadhaar
      const res = await authFetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          pgId: data.pgId,
          bedId: data.bedId,
          checkInDate: new Date().toISOString(),
          advancePaid: 0,
          rentAmount: data.rentAmount ? Number(data.rentAmount) : undefined,
          rentDueDay: data.rentDueDay ? Number(data.rentDueDay) : undefined,
          aadhaar: data.aadhaar?.trim() || undefined,
          notes: data.notes?.trim() || undefined,
        }),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Failed to add tenant'); }
      return res.json();
    },
    onSuccess: () => { invalidateTenants(); toast.success('Tenant added successfully!'); setAddOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      const res = await authFetch(`/api/tenants?bookingId=${bookingId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove tenant');
      return res.json();
    },
    onSuccess: () => { invalidateTenants(); toast.success('Tenant removed'); setDeleteOpen(false); setSelectedTenant(null); },
    onError: () => toast.error('Failed to remove tenant'),
  });

  // Approve / reject onboarding requests
  const approvalMutation = useMutation({
    mutationFn: async ({ bookingId, approve }: { bookingId: string; approve: boolean }) => {
      const res = await authFetch('/api/tenants', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, status: approve ? 'ACTIVE' : 'CANCELLED' }),
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Failed to update'); }
      return res.json();
    },
    onSuccess: (_d, vars) => {
      invalidateTenants();
      toast.success(vars.approve ? 'Tenant approved — they can now use all tenant features' : 'Request declined and bed released');
    },
    onError: (e) => toast.error(e.message),
  });

  const moveMutation = useMutation({
    mutationFn: async ({ bookingId, newBedId }: { bookingId: string; newBedId: string }) => {
      const res = await authFetch('/api/tenants', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId, newBedId }) });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error || 'Failed to move'); }
      return res.json();
    },
    onSuccess: () => { invalidateTenants(); toast.success('Tenant moved!'); setMoveOpen(false); setSelectedTenant(null); },
    onError: (e) => toast.error(e.message),
  });

  const notesMutation = useMutation({
    mutationFn: async ({ bookingId, notes }: { bookingId: string; notes: string }) => {
      const res = await authFetch('/api/tenants', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId, notes }) });
      if (!res.ok) throw new Error('Failed to update notes');
      return res.json();
    },
    onSuccess: () => { invalidateTenants(); toast.success('Notes saved!'); setNoteOpen(false); },
    onError: () => toast.error('Failed to save notes'),
  });

  const rentMutation = useMutation({
    mutationFn: async ({ bookingId, rentAmount, rentDueDay }: { bookingId: string; rentAmount: number; rentDueDay: number }) => {
      const res = await authFetch('/api/tenants', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId, rentAmount, rentDueDay }) });
      if (!res.ok) throw new Error('Failed to update rent');
      return res.json();
    },
    onSuccess: () => { invalidateTenants(); toast.success('Rent details saved!'); setRentOpen(false); setSelectedTenant(null); },
    onError: () => toast.error('Failed to save rent details'),
  });

  const resetForm = () => setForm(emptyForm);
  /** Open the full tenant profile page (OWNER_TENANT_DETAIL). */
  const openTenantDetail = (t: TenantRecord) => {
    const id = t.bookingId || t.booking_id;
    if (!id) return;
    setSelectedTenantId(id);
    setCurrentView('OWNER_TENANT_DETAIL');
  };

  /** Smart popup profile — the default way to view a tenant (no page jump). */
  const openProfilePopup = (t: TenantRecord) => {
    setProfileTenant(t);
    setProfileOpen(true);
  };

  /** Route an action chosen inside the profile popup to the existing dialogs. */
  const handlePopupAction = (a: TenantPopupAction, t: TenantRow) => {
    const rec = t as TenantRecord;
    const bookingKey = t.bookingId || t.booking_id;
    switch (a) {
      case 'chat': setSelectedTenant(rec); setChatOpen(true); break;
      case 'move': openMoveDialog(rec); break;
      case 'notes': openNoteDialog(rec); break;
      case 'rent': openRentDialog(rec); break;
      case 'kyc': openKycDialog(rec); break;
      case 'delete': setSelectedTenant(rec); setDeleteOpen(true); break;
      case 'approve': approvalMutation.mutate({ bookingId: bookingKey, approve: true }); break;
      case 'decline': approvalMutation.mutate({ bookingId: bookingKey, approve: false }); break;
      case 'full': openTenantDetail(rec); break;
    }
  };
  const openMoveDialog = (t: TenantRecord) => { setSelectedTenant(t); setMoveTarget({ roomId: '', bedId: '' }); setMoveOpen(true); };
  const openNoteDialog = (t: TenantRecord) => { setSelectedTenant(t); setTenantNote(t.notes || ''); setNoteOpen(true); };
  const openRentDialog = (t: TenantRecord) => { setSelectedTenant(t); setRentForm({ rentAmount: t.rentAmount != null ? String(t.rentAmount) : '', rentDueDay: String(t.rentDueDay || 5) }); setRentOpen(true); };

  const openKycDialog = async (t: TenantRecord) => {
    setKycOpen(true); setKycLoading(true); setKycDetail(null);
    try {
      const res = await authFetch(`/api/owner/tenant-kyc?userId=${t.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load KYC');
      setKycDetail(data.kyc);
    } catch {
      toast.error('Could not load KYC details');
      setKycOpen(false);
    } finally {
      setKycLoading(false);
    }
  };

  const movePG = pgList.find(p => p.id === selectedTenant?.pgId);
  const moveRooms = movePG?.rooms || [];
  const moveSelectedRoom = moveRooms.find(r => r.id === moveTarget.roomId);
  const moveBeds = moveSelectedRoom?.beds?.filter(b => b.status === 'AVAILABLE' || b.id === selectedTenant?.bedId) || [];

  const statusBadge = (status: string) => {
    switch (status) { case 'ACTIVE': return BADGE.green; case 'PENDING': return BADGE.yellow; case 'CONFIRMED': return BADGE.yellow; case 'COMPLETED': return 'bg-teal-100 text-teal-700'; case 'CANCELLED': return 'bg-gray-100 text-gray-600'; case 'EVICTED': return BADGE.red; default: return 'bg-gray-100 text-gray-700'; }
  };

  const rentStatusBadge = (status: string) => {
    switch (status) { case 'PAID': return BADGE.green; case 'PENDING': return BADGE.yellow; case 'OVERDUE': return BADGE.red; default: return 'bg-gray-100 text-gray-700'; }
  };

  const kycBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED': return <Badge className={`${BADGE.green} gap-1`}><ShieldCheck className="size-3" />KYC Verified</Badge>;
      case 'PENDING': return <Badge className={`${BADGE.yellow} gap-1`}><ShieldQuestion className="size-3" />KYC Pending</Badge>;
      case 'REJECTED': return <Badge className={`${BADGE.red} gap-1`}><ShieldAlert className="size-3" />KYC Rejected</Badge>;
      default: return <Badge className="bg-gray-100 text-gray-600 gap-1"><ShieldAlert className="size-3" />KYC Not Submitted</Badge>;
    }
  };

  const rentStatusLabel = (s?: string) => s === 'PAID' ? 'Rent Paid' : s === 'PENDING' ? 'Pending' : s === 'OVERDUE' ? 'Overdue' : s === 'FAILED' ? 'Failed' : 'No Record';

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Tenant Management</h1>
          <p className="text-muted-foreground mt-1">Onboarding approvals, KYC, rooms, rent &amp; daily coordination</p>
        </div>
        <Dialog open={addOpen} onOpenChange={(v) => { setAddOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white shadow-md">
              <UserPlus className="size-4 mr-2" /> Add Tenant
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add New Tenant</DialogTitle></DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Name *</Label><Input placeholder="Full name" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} /></div>
                <div className="space-y-2"><Label>Phone *</Label><Input placeholder="+91 98765 43210" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Email</Label><Input type="email" placeholder="email@example.com" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} /></div>
                <div className="space-y-2"><Label>Gender</Label>
                  <Select value={form.gender} onValueChange={v => setForm(p => ({ ...p, gender: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent><SelectItem value="MALE">Male</SelectItem><SelectItem value="FEMALE">Female</SelectItem><SelectItem value="OTHER">Other</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Monthly Rent (&#8377;)</Label><Input type="number" placeholder="8000 (default: bed price)" value={form.rentAmount} onChange={e => setForm(p => ({ ...p, rentAmount: e.target.value }))} /></div>
                <div className="space-y-2"><Label>Rent Due Day</Label>
                  <Select value={form.rentDueDay} onValueChange={v => setForm(p => ({ ...p, rentDueDay: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{[1,5,7,10,15,20,25].map(d => <SelectItem key={d} value={String(d)}>{d}th of month</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2"><Label>Aadhaar Number (optional)</Label>
                <Input placeholder="12-digit Aadhaar — seeds tenant KYC" inputMode="numeric" value={form.aadhaar} onChange={e => setForm(p => ({ ...p, aadhaar: e.target.value.replace(/[^\d]/g, '').slice(0, 12) }))} />
                <p className="text-xs text-muted-foreground">Tenant can complete full KYC from their profile later.</p>
              </div>
              <div className="space-y-2"><Label>Notes</Label><Textarea placeholder="Anything worth remembering about this tenant" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} /></div>
              <Separator />
              <p className="text-sm font-semibold text-foreground">Assign to Bed *</p>
              <div className="space-y-3">
                <div className="space-y-2"><Label>PG</Label>
                  <Select value={form.pgId} onValueChange={v => setForm(p => ({ ...p, pgId: v, roomId: '', bedId: '' }))}>
                    <SelectTrigger><SelectValue placeholder="Select PG" /></SelectTrigger>
                    <SelectContent>{pgList.map(pg => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {form.pgId && <div className="space-y-2"><Label>Room</Label>
                  <Select value={form.roomId} onValueChange={v => setForm(p => ({ ...p, roomId: v, bedId: '' }))}>
                    <SelectTrigger><SelectValue placeholder="Select Room" /></SelectTrigger>
                    <SelectContent>{roomsInPG.map(room => <SelectItem key={room.id} value={room.id}>{room.roomCode} - {room.roomType}{room.floor != null ? ` (F${room.floor})` : ''}</SelectItem>)}</SelectContent>
                  </Select>
                </div>}
                {form.roomId && <div className="space-y-2"><Label>Available Bed</Label>
                  {bedsInRoom.length > 0 ? <Select value={form.bedId} onValueChange={v => setForm(p => ({ ...p, bedId: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select Bed" /></SelectTrigger>
                    <SelectContent>{bedsInRoom.map(bed => <SelectItem key={bed.id} value={bed.id}>Bed #{bed.bedNumber}</SelectItem>)}</SelectContent>
                  </Select> : <p className="text-sm text-destructive bg-destructive/10 p-3 rounded-lg">No available beds in this room</p>}
                </div>}
              </div>
              <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white" onClick={() => createMutation.mutate(form)} disabled={createMutation.isPending || !form.name || !form.phone || !form.bedId || !form.pgId}>
                {createMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Check className="size-4 mr-2" />}Add Tenant
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input placeholder="Search by name, phone, email..." className="pl-10" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
        </div>
        <Select value={filterPG} onValueChange={setFilterPG}>
          <SelectTrigger className="w-full sm:w-48"><Filter className="size-4 mr-2 text-muted-foreground" /><SelectValue placeholder="All PGs" /></SelectTrigger>
          <SelectContent><SelectItem value="all">All PGs</SelectItem>{pgList.map(pg => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="All Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tenants</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="approvals">Awaiting approval {pendingCount > 0 ? `(${pendingCount})` : ''}</SelectItem>
            <SelectItem value="kyc">KYC incomplete {kycPendingCount > 0 ? `(${kycPendingCount})` : ''}</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {pendingCount > 0 && (
        <button
          onClick={() => setFilterStatus('approvals')}
          className="w-full flex items-center gap-3 p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors text-left"
        >
          <Clock className="size-5 shrink-0" />
          <span className="text-sm font-medium flex-1">{pendingCount} onboarding request{pendingCount !== 1 ? 's' : ''} waiting for your approval</span>
          <Badge className={BADGE.yellow}>Review</Badge>
        </button>
      )}

      <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5 w-fit">
        <Users className="size-3.5 mr-1.5" />{filteredTenants.length} Tenant{filteredTenants.length !== 1 ? 's' : ''}
      </Badge>

      {isLoading ? (
        <div className="space-y-3">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : isError ? (
        /* Visible failure state — the page must never blank out silently */
        <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
          <Users className="size-12 text-destructive/60 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load tenants</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
          <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
        </CardContent></Card>
      ) : filteredTenants.length === 0 ? (
        <Card className="border-dashed"><CardContent className="p-12 text-center">
          <Users className="size-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">No Tenants Found</h3>
          <p className="text-sm text-muted-foreground mt-1">{pgList.length === 0 ? 'Add a PG property first, then add tenants' : 'Click &quot;Add Tenant&quot; to get started'}</p>
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {/* Desktop sheet-style sortable table (Google-Sheets feel: dense, sortable, scannable) */}
          <div className="hidden md:block rounded-xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-muted/90 backdrop-blur border-b">
                    {([
                      ['name', 'Tenant'],
                      ['pgName', 'PG / Bed'],
                      ['rentAmount', 'Rent'],
                      ['status', 'Status'],
                      ['followUpDate', 'Follow-up'],
                      ['joinedAt', 'Joined'],
                    ] as const).map(([key, label]) => (
                      <th key={key} className="px-3 py-2.5 text-left font-medium text-muted-foreground whitespace-nowrap">
                        <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 hover:text-foreground transition-colors">
                          {label}
                          {sortKey === key && (sortDir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                        </button>
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-left font-medium text-muted-foreground whitespace-nowrap">Contact</th>
                    <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">Quick actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTenants.map((tenant: TenantRecord) => {
                    const isPending = tenant.status === 'PENDING';
                    const rentStatus = tenant.currentMonthRentStatus || 'NO_RECORD';
                    const bookingKey = tenant.bookingId || tenant.booking_id;
                    return (
                      <tr
                        key={bookingKey}
                        className={`border-b last:border-0 hover:bg-muted/40 cursor-pointer transition-colors ${isPending ? 'bg-amber-50/50' : ''}`}
                        onClick={() => openProfilePopup(tenant)}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar className="size-8 shrink-0">
                              <AvatarFallback className="bg-brand-teal/15 text-brand-teal font-semibold text-xs">{(tenant.name || '?').charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate max-w-[160px]">{tenant.name || 'Unknown'}</p>
                              <p className="text-xs text-muted-foreground truncate">{tenant.phone || tenant.email || ''}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-foreground truncate max-w-[150px]">{tenant.pgName || '—'}</p>
                          <p className="text-xs text-muted-foreground">{tenant.roomCode ? `Room ${tenant.roomCode}` : ''}{tenant.bedNumber != null ? ` · Bed #${tenant.bedNumber}` : ''}</p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {!isPending && typeof tenant.rentAmount === 'number' && !isNaN(tenant.rentAmount) ? (
                            <>
                              <span className="font-medium text-foreground">{formatCurrency(tenant.rentAmount)}</span>
                              <span className="block text-[10px] text-muted-foreground">due {tenant.rentDueDay}th</span>
                            </>
                          ) : <span className="text-muted-foreground">{isPending ? '—' : 'Not set'}</span>}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge className={statusBadge(tenant.status)}>{isPending ? 'AWAITING' : tenant.status}</Badge>
                            {!isPending && <Badge className={rentStatusBadge(rentStatus)}>{rentStatusLabel(rentStatus)}</Badge>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">{followUpChip(tenant) || <span className="text-muted-foreground text-xs">—</span>}</td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{tenant.joinedAt ? formatDate(tenant.joinedAt) : '—'}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {tenant.phone ? (
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`tel:${tenant.phone.replace(/\D/g, '')}`}
                                className="flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-brand-teal transition-colors"
                                title="Call tenant"
                              >
                                <Phone className="size-3.5 text-emerald-600" />{tenant.phone}
                              </a>
                              <a
                                href={`https://wa.me/${(() => { const d = tenant.phone.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-md bg-green-100 text-green-700 hover:bg-green-200 transition-colors"
                                title="WhatsApp"
                                aria-label={`WhatsApp ${tenant.name || 'tenant'}`}
                              >
                                <MessageSquare className="size-3.5" />
                              </a>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-xs">No number</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {isPending ? (
                              <>
                                <button onClick={() => approvalMutation.mutate({ bookingId: bookingKey, approve: true })} disabled={approvalMutation.isPending} className="p-2 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition-colors disabled:opacity-50" title="Approve onboarding"><Check className="size-3.5" /></button>
                                <button onClick={() => approvalMutation.mutate({ bookingId: bookingKey, approve: false })} disabled={approvalMutation.isPending} className="p-2 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition-colors disabled:opacity-50" title="Decline request"><X className="size-3.5" /></button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => { setSelectedTenant(tenant); setChatOpen(true); }} className="p-2 rounded-lg bg-brand-teal/10 text-brand-teal hover:bg-brand-teal/20 transition-colors" title="Chat with tenant"><MessageCircle className="size-3.5" /></button>
                                {tenant.phone && (
                                  <a href={`https://wa.me/${(() => { const d = tenant.phone.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}?text=${encodeURIComponent(`Hi ${tenant.name}, this is regarding your stay at our PG. - ${currentUser?.name || 'StayEg Owner'}`)}`} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition-colors" title="WhatsApp"><MessageSquare className="size-3.5" /></a>
                                )}
                                <button onClick={() => openRentDialog(tenant)} className="p-2 rounded-lg bg-teal-100 text-teal-700 hover:bg-teal-200 transition-colors" title="Rent details"><IndianRupee className="size-3.5" /></button>
                                <button onClick={() => openProfilePopup(tenant)} className="p-2 rounded-lg bg-muted text-muted-foreground hover:bg-muted/70 transition-colors" title="Open full profile"><ChevronRight className="size-3.5" /></button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
          {sortedTenants.map((tenant: TenantRecord, index: number) => {
            const isPending = tenant.status === 'PENDING';
            const rentStatus = tenant.currentMonthRentStatus || 'NO_RECORD';
            const bookingKey = tenant.bookingId || tenant.booking_id;
            return (
              <motion.div key={bookingKey} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.03 }}>
                <Card
                  className={`hover:shadow-md hover:border-brand-teal/40 cursor-pointer transition-all ${isPending ? 'border-amber-300 bg-amber-50/40' : ''}`}
                  onClick={() => openProfilePopup(tenant)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfilePopup(tenant); } }}
                  title="Open tenant profile"
                  aria-label={`Open profile of ${tenant.name || 'tenant'}`}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-11 shrink-0">
                        <AvatarFallback className="bg-brand-teal/15 text-brand-teal font-semibold text-sm">{(tenant.name || '?').charAt(0).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-foreground">{tenant.name || 'Unknown'}</h3>
                          <Badge className={statusBadge(tenant.status)}>{tenant.status === 'PENDING' ? 'AWAITING APPROVAL' : tenant.status}</Badge>
                          {!isPending && <Badge className={rentStatusBadge(rentStatus)}>{rentStatusLabel(rentStatus)}</Badge>}
                          {kycBadge(tenant.kycStatus)}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
                          {tenant.phone && (
                            <a href={`tel:${tenant.phone.replace(/\D/g, '')}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 text-emerald-700 font-medium" title="Call tenant"><Phone className="size-3" />{tenant.phone}</a>
                          )}
                          {tenant.pgName && <span>{tenant.pgName}</span>}
                          {tenant.roomCode && <span className="flex items-center gap-1"><BedDouble className="size-3" />Room {tenant.roomCode}-{tenant.bedNumber != null ? `#${tenant.bedNumber}` : '?'}{tenant.floor != null ? ` · F${tenant.floor}` : ''}</span>}
                          {!isPending && <span className={`font-medium ${TEXT_COLOR.greenLight}`}>{typeof tenant.rentAmount === 'number' && !isNaN(tenant.rentAmount) ? `${formatCurrency(tenant.rentAmount)}/mo` : 'Rent not set'}</span>}
                          {followUpChip(tenant)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isPending ? (
                          <>
                            <button onClick={(e) => { e.stopPropagation(); approvalMutation.mutate({ bookingId: bookingKey, approve: true }); }} disabled={approvalMutation.isPending} className="p-2 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition-colors disabled:opacity-50" title="Approve onboarding"><Check className="size-3.5" /></button>
                            <button onClick={(e) => { e.stopPropagation(); approvalMutation.mutate({ bookingId: bookingKey, approve: false }); }} disabled={approvalMutation.isPending} className="p-2 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition-colors disabled:opacity-50" title="Decline request"><X className="size-3.5" /></button>
                          </>
                        ) : (
                          <>
                            <button onClick={(e) => { e.stopPropagation(); setSelectedTenant(tenant); setChatOpen(true); }} className="p-2 rounded-lg bg-brand-teal/10 text-brand-teal hover:bg-brand-teal/20 transition-colors" title="Chat with tenant"><MessageCircle className="size-3.5" /></button>
                            {tenant.phone && (
                              <a href={`https://wa.me/${(() => { const d = tenant.phone.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}?text=${encodeURIComponent(`Hi ${tenant.name}, this is regarding your stay at our PG. - ${currentUser?.name || 'StayEg Owner'}`)}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="p-2 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition-colors" title="WhatsApp"><MessageSquare className="size-3.5" /></a>
                            )}
                          </>
                        )}
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
          </div>
        </div>
      )}

      {/* Smart tenant profile popup — row tap shows the profile in place */}
      <TenantProfilePopup
        tenant={profileTenant}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onAction={handlePopupAction}
      />

      {/* Live chat dialog */}
      <Dialog open={chatOpen} onOpenChange={setChatOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden">
          <DialogHeader className="sr-only"><DialogTitle>Chat with {selectedTenant?.name}</DialogTitle></DialogHeader>
          {selectedTenant && chatOpen && (
            <ChatThread
              selfId={currentUser?.id || ''}
              otherUserId={selectedTenant.id}
              otherName={selectedTenant.name || 'Tenant'}
              otherSub={`${selectedTenant.pgName || ''}${selectedTenant.bedNumber != null ? ` · bed #${selectedTenant.bedNumber}` : ''}`}
              otherPhone={selectedTenant.phone || null}
              className="h-[65vh] border-0 rounded-none"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Move bed dialog */}
      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Move Tenant to Another Bed</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2"><Label>Room</Label>
              <Select value={moveTarget.roomId} onValueChange={v => setMoveTarget(p => ({ ...p, roomId: v, bedId: '' }))}>
                <SelectTrigger><SelectValue placeholder="Select Room" /></SelectTrigger>
                <SelectContent>{moveRooms.map(room => <SelectItem key={room.id} value={room.id}>{room.roomCode} - {room.roomType}{room.floor != null ? ` (F${room.floor})` : ''}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {moveTarget.roomId && (
              <div className="space-y-2"><Label>Bed</Label>
                <Select value={moveTarget.bedId} onValueChange={v => setMoveTarget(p => ({ ...p, bedId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select Bed" /></SelectTrigger>
                  <SelectContent>{moveBeds.map(bed => <SelectItem key={bed.id} value={bed.id}>Bed #{bed.bedNumber}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white" disabled={!moveTarget.bedId || moveMutation.isPending} onClick={() => selectedTenant && moveMutation.mutate({ bookingId: selectedTenant.bookingId || selectedTenant.booking_id, newBedId: moveTarget.bedId })}>
              {moveMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ArrowRightLeft className="size-4 mr-2" />}Move Tenant
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Notes dialog */}
      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Tenant Notes</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <Textarea rows={4} placeholder="Preferences, payment behaviour, background..." value={tenantNote} onChange={e => setTenantNote(e.target.value)} />
            <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white" disabled={notesMutation.isPending} onClick={() => selectedTenant && notesMutation.mutate({ bookingId: selectedTenant.bookingId || selectedTenant.booking_id, notes: tenantNote })}>
              {notesMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <StickyNote className="size-4 mr-2" />}Save Notes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rent details dialog */}
      <Dialog open={rentOpen} onOpenChange={setRentOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Rent Details</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2"><Label>Monthly Rent (&#8377;)</Label>
              <Input type="number" value={rentForm.rentAmount} onChange={e => setRentForm(p => ({ ...p, rentAmount: e.target.value }))} />
              <p className="text-xs text-muted-foreground">Leave empty to fall back to the bed&apos;s default price.</p>
            </div>
            <div className="space-y-2"><Label>Rent Due Day</Label>
              <Select value={rentForm.rentDueDay} onValueChange={v => setRentForm(p => ({ ...p, rentDueDay: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{[1,5,7,10,15,20,25].map(d => <SelectItem key={d} value={String(d)}>{d}th of month</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal text-white" disabled={rentMutation.isPending || !rentForm.rentAmount} onClick={() => selectedTenant && rentMutation.mutate({ bookingId: selectedTenant.bookingId || selectedTenant.booking_id, rentAmount: Number(rentForm.rentAmount), rentDueDay: Number(rentForm.rentDueDay) || 5 })}>
              {rentMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <BadgeCheck className="size-4 mr-2" />}Save Rent Details
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* KYC details dialog */}
      <Dialog open={kycOpen} onOpenChange={setKycOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Tenant KYC</DialogTitle></DialogHeader>
          {kycLoading ? (
            <div className="space-y-3 py-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
          ) : kycDetail ? (
            <div className="space-y-3 pt-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                {kycBadge(kycDetail.status)}
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-3">
                <div><span className="text-muted-foreground">Aadhaar</span><p className="font-medium">{kycDetail.idNumberMasked || 'Not provided'}</p></div>
                <div><span className="text-muted-foreground">PAN</span><p className="font-medium">{kycDetail.panMasked || 'Not provided'}</p></div>
                <div><span className="text-muted-foreground">Document type</span><p className="font-medium">{kycDetail.documentType || '—'}</p></div>
                <div><span className="text-muted-foreground">Occupation</span><p className="font-medium">{kycDetail.occupation || '—'}</p></div>
                <div className="col-span-2"><span className="text-muted-foreground">Permanent address</span><p className="font-medium">{kycDetail.permanentAddress || 'Not provided'}</p></div>
              </div>
              <Separator />
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">Documents:</span>
                <Badge variant="outline" className={kycDetail.documents?.aadhaarFront ? BADGE.green : 'bg-gray-100 text-gray-600'}>ID front {kycDetail.documents?.aadhaarFront ? 'Yes' : 'No'}</Badge>
                <Badge variant="outline" className={kycDetail.documents?.aadhaarBack ? BADGE.green : 'bg-gray-100 text-gray-600'}>ID back {kycDetail.documents?.aadhaarBack ? 'Yes' : 'No'}</Badge>
                <Badge variant="outline" className={kycDetail.documents?.selfie ? BADGE.green : 'bg-gray-100 text-gray-600'}>Selfie {kycDetail.documents?.selfie ? 'Yes' : 'No'}</Badge>
              </div>
              {kycDetail.updatedAt && <p className="text-xs text-muted-foreground">Last updated {formatDate(kycDetail.updatedAt)}</p>}
              <p className="text-xs text-muted-foreground">Tenants complete KYC from Profile → KYC Verification, with optional AI auto-read of their Aadhaar/PAN photo.</p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove this tenant?</AlertDialogTitle>
            <AlertDialogDescription>{selectedTenant?.name}&apos;s booking will be cancelled and the bed freed. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white" onClick={() => selectedTenant && deleteMutation.mutate(selectedTenant.bookingId || selectedTenant.booking_id)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
