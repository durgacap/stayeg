'use client';

import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Search, MessageCircle, Plus, Phone, Loader2, UserPlus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { getWhatsAppLink } from '@/lib/whatsapp';
import { WHATSAPP_TEMPLATES } from '@/lib/whatsapp';

// Demo data fallback
const DEMO_TENANTS = [
  { id: 't1', name: 'Vikram Singh', phone: '+919123456789', email: 'vikram@email.com', pgName: 'Sunrise PG', room: 'A101', bed: 1, rent: 12000, status: 'ACTIVE', checkIn: '2025-10-15', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram' },
  { id: 't2', name: 'Ananya Reddy', phone: '+919123456790', email: 'ananya@email.com', pgName: 'Ladies Paradise PG', room: 'C101', bed: 1, rent: 14000, status: 'ACTIVE', checkIn: '2025-11-01', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya' },
  { id: 't3', name: 'Rohan Mehta', phone: '+919123456791', email: 'rohan@email.com', pgName: 'Green Valley PG', room: 'B101', bed: 1, rent: 8500, status: 'ACTIVE', checkIn: '2025-09-20', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan' },
  { id: 't4', name: 'Sneha Joshi', phone: '+919123456792', email: 'sneha@email.com', pgName: 'Ladies Paradise PG', room: 'C101', bed: 2, rent: 14000, status: 'ACTIVE', checkIn: '2025-12-01', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha' },
  { id: 't5', name: 'Karthik Nair', phone: '+919123456793', email: 'karthik@email.com', pgName: 'Tech Hub PG', room: 'D101', bed: 1, rent: 11000, status: 'ACTIVE', checkIn: '2025-11-15', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik' },
  { id: 't6', name: 'Divya Gupta', phone: '+919123456794', email: 'divya@email.com', pgName: 'Sunrise PG', room: 'A101', bed: 2, rent: 12000, status: 'ACTIVE', checkIn: '2025-12-10', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Divya' },
  { id: 't7', name: 'Arun Kumar', phone: '+919123456795', email: 'arun@email.com', pgName: 'Sunrise PG', room: 'A102', bed: 1, rent: 12000, status: 'PENDING', checkIn: '2026-01-01', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Arun' },
  { id: 't8', name: 'Pooja Iyer', phone: '+919123456796', email: 'pooja@email.com', pgName: 'Ladies Paradise PG', room: 'C102', bed: 1, rent: 14000, status: 'ACTIVE', checkIn: '2025-11-20', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Pooja' },
];

export { DEMO_TENANTS };

interface TenantItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  pgName: string;
  room: string;
  bed: number;
  rent: number;
  status: string;
  checkIn: string;
  avatar: string;
}

// ---------------------------------------------------------------------------
// Add Tenant Dialog
// ---------------------------------------------------------------------------
const PG_OPTIONS = ['Sunrise PG', 'Green Valley PG', 'Ladies Paradise PG', 'Tech Hub PG'];

interface AddTenantForm {
  name: string;
  phone: string;
  email: string;
  gender: string;
  pgId: string;
  roomId: string;
  rentAmount: string;
}

function AddTenantDialog({ open, onOpenChange, onSuccess }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState<AddTenantForm>({
    name: '',
    phone: '',
    email: '',
    gender: 'MALE',
    pgId: '',
    roomId: '',
    rentAmount: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const ownerId = useAppStore((s) => s.currentUser?.id || 'owner-1');
  const showToast = useAppStore((s) => s.showToast);

  const resetForm = () => {
    setForm({ name: '', phone: '', email: '', gender: 'MALE', pgId: '', roomId: '', rentAmount: '' });
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      showToast('Name and Phone are required');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          gender: form.gender || undefined,
          pgId: form.pgId || undefined,
          roomId: form.roomId.trim() || undefined,
          rentAmount: form.rentAmount ? Number(form.rentAmount) : undefined,
          checkInDate: new Date().toISOString().split('T')[0],
          status: 'ACTIVE',
        }),
      });

      if (res.ok) {
        showToast(`${form.name.trim()} added successfully!`);
        resetForm();
        onOpenChange(false);
        onSuccess();
      } else {
        const json = await res.json().catch(() => null);
        showToast(json?.error || 'Failed to add tenant');
      }
    } catch {
      showToast('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-brand-teal" />
            Add New Tenant
          </DialogTitle>
          <DialogDescription>Fill in the tenant details below</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="tenant-name">Name *</Label>
            <Input
              id="tenant-name"
              placeholder="Full name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="rounded-xl h-11"
            />
          </div>

          {/* Phone */}
          <div className="space-y-1.5">
            <Label htmlFor="tenant-phone">Phone *</Label>
            <Input
              id="tenant-phone"
              placeholder="+91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="rounded-xl h-11"
            />
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="tenant-email">Email</Label>
            <Input
              id="tenant-email"
              type="email"
              placeholder="tenant@email.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="rounded-xl h-11"
            />
          </div>

          {/* Gender */}
          <div className="space-y-1.5">
            <Label>Gender</Label>
            <Select value={form.gender} onValueChange={(v) => setForm((f) => ({ ...f, gender: v }))}>
              <SelectTrigger className="rounded-xl h-11">
                <SelectValue placeholder="Select gender" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MALE">Male</SelectItem>
                <SelectItem value="FEMALE">Female</SelectItem>
                <SelectItem value="OTHER">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* PG */}
          <div className="space-y-1.5">
            <Label>PG</Label>
            <Select value={form.pgId} onValueChange={(v) => setForm((f) => ({ ...f, pgId: v }))}>
              <SelectTrigger className="rounded-xl h-11">
                <SelectValue placeholder="Select PG" />
              </SelectTrigger>
              <SelectContent>
                {PG_OPTIONS.map((pg) => (
                  <SelectItem key={pg} value={pg}>{pg}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Room */}
          <div className="space-y-1.5">
            <Label htmlFor="tenant-room">Room</Label>
            <Input
              id="tenant-room"
              placeholder="e.g., A101"
              value={form.roomId}
              onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value }))}
              className="rounded-xl h-11"
            />
          </div>

          {/* Rent Amount */}
          <div className="space-y-1.5">
            <Label htmlFor="tenant-rent">Rent Amount (₹)</Label>
            <Input
              id="tenant-rent"
              type="number"
              placeholder="12000"
              value={form.rentAmount}
              onChange={(e) => setForm((f) => ({ ...f, rentAmount: e.target.value }))}
              className="rounded-xl h-11"
            />
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl h-11">
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting} className="rounded-xl h-11">
            {submitting ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Plus className="size-4 mr-2" />}
            Add Tenant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Tenants Screen
// ---------------------------------------------------------------------------
export default function TenantsScreen() {
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const { currentUser, setCurrentView, setSelectedTenantId, setNewMessageContext, showToast } = useAppStore();
  const queryClient = useQueryClient();
  const ownerId = currentUser?.id || 'owner-1';

  // Fetch tenants from API
  const { data: apiTenants, isLoading } = useQuery({
    queryKey: ['tenants', ownerId],
    queryFn: async () => {
      const res = await fetch(`/api/tenants?ownerId=${encodeURIComponent(ownerId)}`);
      if (!res.ok) throw new Error('Failed to fetch tenants');
      const json = await res.json();
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map((t: Record<string, unknown>) => ({
          id: t.id,
          name: t.name,
          phone: t.phone,
          email: t.email,
          pgName: t.pgId || 'StayEg PG',
          room: t.roomId || '-',
          bed: 1,
          rent: t.rentAmount || 0,
          status: t.status || 'ACTIVE',
          checkIn: t.checkInDate || new Date().toISOString(),
          avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(String(t.name))}`,
        })) as TenantItem[];
      }
      return null;
    },
  });

  // Use API data or fall back to demo
  const allTenants: TenantItem[] = apiTenants || DEMO_TENANTS;

  const filtered = useMemo(() => {
    if (!search.trim()) return allTenants;
    const q = search.toLowerCase();
    return allTenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.pgName.toLowerCase().includes(q) ||
        t.room.toLowerCase().includes(q) ||
        t.phone.includes(q)
    );
  }, [search, allTenants]);

  const handleWhatsApp = (tenant: TenantItem) => {
    const msg = WHATSAPP_TEMPLATES.RENT_REMINDER(tenant.name.split(' ')[0], tenant.rent, tenant.pgName);
    const link = getWhatsAppLink(tenant.phone, msg);
    window.open(link, '_blank');
    showToast('Opening WhatsApp...');
  };

  const handleMessage = (tenant: TenantItem) => {
    setNewMessageContext({
      recipientId: tenant.id,
      recipientName: tenant.name,
      recipientPhone: tenant.phone,
    });
    setCurrentView('NEW_MESSAGE');
  };

  const handleTenantClick = (tenant: TenantItem) => {
    setSelectedTenantId(tenant.id);
    setCurrentView('TENANT_DETAIL');
  };

  const handleAddSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['tenants', ownerId] });
  };

  return (
    <div className="px-4 py-4">
      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Search tenants, rooms, PG..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 h-11 rounded-xl"
        />
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 text-brand-teal animate-spin" />
          <span className="ml-2 text-sm text-muted-foreground">Loading tenants...</span>
        </div>
      )}

      {/* Count */}
      {!isLoading && (
        <p className="text-xs text-muted-foreground mb-3">
          {filtered.length} tenant{filtered.length !== 1 ? 's' : ''} found
        </p>
      )}

      {/* Tenant List */}
      {!isLoading && (
        <div className="space-y-3">
          {filtered.map((tenant, i) => (
            <motion.div
              key={tenant.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.2 }}
            >
              <Card
                className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => handleTenantClick(tenant)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="size-11">
                      <AvatarImage src={tenant.avatar} alt={tenant.name} />
                      <AvatarFallback className="bg-brand-teal/10 text-brand-teal text-xs font-semibold">
                        {tenant.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-semibold text-sm text-foreground truncate">{tenant.name}</p>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] px-1.5 py-0 h-5 shrink-0 ${
                            tenant.status === 'ACTIVE'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-amber-500/10 text-amber-600'
                          }`}
                        >
                          {tenant.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {tenant.pgName} · Room {tenant.room} · Bed {tenant.bed}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ₹{tenant.rent.toLocaleString()}/mo
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleWhatsApp(tenant); }}
                        className="size-10 rounded-xl bg-green-500/10 flex items-center justify-center hover:bg-green-500/20 transition-colors"
                        aria-label="WhatsApp"
                      >
                        <svg viewBox="0 0 24 24" className="size-5 text-green-600" fill="currentColor">
                          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                        </svg>
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleMessage(tenant); }}
                        className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center hover:bg-blue-500/20 transition-colors"
                        aria-label="Message"
                      >
                        <MessageCircle className="size-5 text-blue-500" />
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}

          {filtered.length === 0 && (
            <div className="text-center py-12">
              <p className="text-sm text-muted-foreground">No tenants found</p>
            </div>
          )}
        </div>
      )}

      {/* Floating Add Button */}
      <button
        onClick={() => setAddOpen(true)}
        className="fixed bottom-20 right-4 max-w-lg z-30 size-14 rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal shadow-lg flex items-center justify-center hover:shadow-xl transition-shadow"
        style={{ right: 'max(1rem, calc((100vw - 32rem) / 2 + 1rem))' }}
        aria-label="Add Tenant"
      >
        <Plus className="size-6 text-white" />
      </button>

      {/* Add Tenant Dialog */}
      <AddTenantDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSuccess={handleAddSuccess}
      />
    </div>
  );
}
