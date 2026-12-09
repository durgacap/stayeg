'use client';

/**
 * TenantProfilePopup — smart in-place profile for the Tenants sheet.
 *
 * The owner taps a tenant row and gets a full profile POPUP here (no page
 * jump): live contact actions (call / WhatsApp / email), stay details, rent
 * history, complaints, follow-up, notes and every quick action.
 *
 * Data: GET /api/owner/tenant-profile?bookingId=<uuid> (same contract as the
 * full detail page). While it loads, the row data already in hand renders
 * instantly so the popup never feels empty.
 */

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Phone, Mail, MessageSquare, MessageCircle, ShieldCheck, ShieldAlert, ShieldQuestion,
  IndianRupee, BedDouble, Building2, CalendarDays, CalendarClock, ArrowRightLeft,
  StickyNote, Trash2, BadgeCheck, Loader2, X, AlertTriangle, Copy, Check,
} from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { BADGE } from '@/lib/constants';
import { useAppStore } from '@/store/use-app-store';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

const formatDate = (date?: string) =>
  date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Local 10-digit numbers get the 91 country code for wa.me/tel links. */
const toWaNumber = (phone?: string): string => {
  let d = (phone || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  return d;
};

/** Minimal row shape passed in from the Tenants sheet (instant render). */
export interface TenantRow {
  id: string;
  bookingId: string;
  booking_id?: string;
  name?: string;
  phone?: string;
  email?: string;
  gender?: string;
  pgName?: string;
  roomCode?: string;
  bedNumber?: number;
  floor?: number;
  rentAmount?: number;
  rentDueDay: number;
  status: string;
  kycStatus: string;
  checkInDate?: string;
  joinedAt?: string;
  advancePaid?: number;
  currentMonthRentStatus?: string;
  notes?: string;
  followUpDate?: string;
  followUpNote?: string;
}

interface ProfileData {
  tenant?: { occupation?: string; isVerified?: boolean };
  kyc?: { status?: string; documentType?: string; idNumberMasked?: string; panNumberMasked?: string; occupation?: string; permanentAddress?: string };
  rent?: {
    amount?: number;
    rentDueDay?: number;
    currentMonthStatus?: string;
    records?: { id: string; month: string; amount: number; status: string; dueDate?: string; paidDate?: string; method?: string }[];
  };
  complaints?: { id: string; title: string; status: string; createdAt?: string }[];
  wifi?: { wifiName?: string; wifiPassword?: string };
  notes?: { bookingNote?: string; tenantNotes?: string };
  pg?: { name?: string; address?: string };
}

export type TenantPopupAction =
  | 'chat' | 'move' | 'notes' | 'rent' | 'kyc' | 'delete' | 'full' | 'approve' | 'decline';

interface TenantProfilePopupProps {
  tenant: TenantRow | null;
  open: boolean;
  onClose: () => void;
  onAction: (action: TenantPopupAction, tenant: TenantRow) => void;
}

const statusBadge = (status: string) => {
  switch (status) {
    case 'ACTIVE': return BADGE.green;
    case 'PENDING': case 'CONFIRMED': return BADGE.yellow;
    case 'COMPLETED': return 'bg-teal-100 text-teal-700';
    case 'CANCELLED': return 'bg-gray-100 text-gray-600';
    case 'EVICTED': return BADGE.red;
    default: return 'bg-gray-100 text-gray-700';
  }
};

const rentBadge = (status?: string) => {
  switch (status) {
    case 'PAID': return BADGE.green;
    case 'PENDING': return BADGE.yellow;
    case 'OVERDUE': return BADGE.red;
    default: return 'bg-gray-100 text-gray-600';
  }
};

const rentLabel = (s?: string) =>
  s === 'PAID' ? 'Paid' : s === 'PENDING' ? 'Pending' : s === 'OVERDUE' ? 'Overdue' : s === 'FAILED' ? 'Failed' : 'No record';

const kycBadge = (status: string) => {
  switch (status) {
    case 'VERIFIED': return { cls: BADGE.green, icon: ShieldCheck, label: 'KYC Verified' };
    case 'PENDING': return { cls: BADGE.yellow, icon: ShieldQuestion, label: 'KYC Pending' };
    case 'REJECTED': return { cls: BADGE.red, icon: ShieldAlert, label: 'KYC Rejected' };
    default: return { cls: 'bg-gray-100 text-gray-600', icon: ShieldAlert, label: 'KYC Not Submitted' };
  }
};

export default function TenantProfilePopup({ tenant, open, onClose, onAction }: TenantProfilePopupProps) {
  const { currentUser } = useAppStore();
  const [copied, setCopied] = useState(false);

  const bookingKey = tenant ? (tenant.bookingId || tenant.booking_id || '') : '';

  const { data: profile, isLoading } = useQuery({
    queryKey: ['tenant-profile-popup', bookingKey],
    queryFn: async () => {
      const res = await authFetch(`/api/owner/tenant-profile?bookingId=${bookingKey}`);
      if (!res.ok) throw new Error('Failed to load profile');
      return res.json() as Promise<ProfileData>;
    },
    enabled: open && !!bookingKey,
    staleTime: 30_000,
  });

  if (!tenant) return null;

  const isPending = tenant.status === 'PENDING';
  const phone = tenant.phone || '';
  const waMsg = encodeURIComponent(
    `Hi ${tenant.name || 'there'}, this is regarding your stay at ${tenant.pgName || 'the PG'}. - ${currentUser?.name || 'StayEg Owner'}`
  );
  const kyc = kycBadge(tenant.kycStatus);
  const rentStatus = tenant.currentMonthRentStatus || profile?.rent?.currentMonthStatus || 'NO_RECORD';
  const rentAmount = typeof tenant.rentAmount === 'number' ? tenant.rentAmount : profile?.rent?.amount;
  const complaints = profile?.complaints || [];
  const openComplaints = complaints.filter((c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS').length;
  const rentRecords = (profile?.rent?.records || []).slice(0, 4);

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      toast.success('Phone number copied');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy number');
    }
  };

  const action = (a: TenantPopupAction) => {
    onClose();
    onAction(a, tenant);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader className="sr-only">
          <DialogTitle>Tenant profile — {tenant.name}</DialogTitle>
        </DialogHeader>

        {/* Header — identity + status */}
        <div className="flex items-start gap-3 pt-1">
          <Avatar className="size-12 shrink-0">
            <AvatarFallback className="bg-brand-teal/15 text-brand-teal font-bold text-lg">
              {(tenant.name || '?').charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-foreground truncate">{tenant.name || 'Unknown tenant'}</h2>
            <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
              <Badge className={`${statusBadge(tenant.status)} text-[10px]`}>{isPending ? 'AWAITING APPROVAL' : tenant.status}</Badge>
              {!isPending && <Badge className={`${rentBadge(rentStatus)} text-[10px]`}>{rentLabel(rentStatus)}</Badge>}
              <Badge className={`${kyc.cls} gap-1 text-[10px]`}><kyc.icon className="size-3" />{kyc.label}</Badge>
            </div>
          </div>
        </div>

        {/* Contact strip — the #1 ask: numbers always visible & tappable */}
        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Contact</p>
          {phone ? (
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={`tel:${toWaNumber(phone)}`}
                className="flex items-center gap-2 h-10 px-3.5 rounded-lg bg-emerald-100 text-emerald-800 font-semibold text-sm hover:bg-emerald-200 transition-colors"
                title="Call tenant"
              >
                <Phone className="size-4" />{phone}
              </a>
              <a
                href={`https://wa.me/${toWaNumber(phone)}?text=${waMsg}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 h-10 px-3 rounded-lg bg-green-100 text-green-800 text-sm font-medium hover:bg-green-200 transition-colors"
                title="WhatsApp tenant"
              >
                <MessageSquare className="size-4" />WhatsApp
              </a>
              <button
                onClick={copyPhone}
                className="size-10 rounded-lg bg-muted text-muted-foreground hover:bg-muted/70 transition-colors flex items-center justify-center"
                title="Copy number"
                aria-label="Copy phone number"
              >
                {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No phone number on file</p>
          )}
          {tenant.email && (
            <a href={`mailto:${tenant.email}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
              <Mail className="size-3.5" />{tenant.email}
            </a>
          )}
        </div>

        {/* Pending onboarding — decision actions right in the popup */}
        {isPending && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-center gap-3">
            <CalendarClock className="size-5 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-900 flex-1">This tenant filled the joining form and is waiting for your approval.</p>
            <div className="flex gap-2">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => action('approve')}>
                <BadgeCheck className="size-3.5 mr-1" />Approve
              </Button>
              <Button size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50" onClick={() => action('decline')}>
                <X className="size-3.5 mr-1" />Decline
              </Button>
            </div>
          </div>
        )}

        {/* Stay details */}
        <div className="grid grid-cols-2 gap-2.5 text-sm">
          <div className="rounded-lg border border-border/70 p-2.5 flex items-center gap-2.5">
            <Building2 className="size-4 text-brand-teal shrink-0" />
            <div className="min-w-0"><p className="text-[10px] text-muted-foreground">PG</p><p className="font-medium truncate">{tenant.pgName || profile?.pg?.name || '—'}</p></div>
          </div>
          <div className="rounded-lg border border-border/70 p-2.5 flex items-center gap-2.5">
            <BedDouble className="size-4 text-brand-teal shrink-0" />
            <div className="min-w-0"><p className="text-[10px] text-muted-foreground">Room / Bed</p><p className="font-medium truncate">{tenant.roomCode ? `Room ${tenant.roomCode}` : '—'}{tenant.bedNumber != null ? ` · #${tenant.bedNumber}` : ''}</p></div>
          </div>
          <div className="rounded-lg border border-border/70 p-2.5 flex items-center gap-2.5">
            <IndianRupee className="size-4 text-emerald-600 shrink-0" />
            <div className="min-w-0"><p className="text-[10px] text-muted-foreground">Rent / due day</p><p className="font-medium truncate">{rentAmount != null ? `${formatCurrency(rentAmount)}` : 'Not set'} · {tenant.rentDueDay || profile?.rent?.rentDueDay || 5}th</p></div>
          </div>
          <div className="rounded-lg border border-border/70 p-2.5 flex items-center gap-2.5">
            <CalendarDays className="size-4 text-sky-600 shrink-0" />
            <div className="min-w-0"><p className="text-[10px] text-muted-foreground">Checked in</p><p className="font-medium truncate">{formatDate(tenant.checkInDate || tenant.joinedAt)}</p></div>
          </div>
        </div>

        {/* Rent history */}
        {!isPending && (isLoading ? (
          <div className="flex gap-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-24 rounded-lg" />)}</div>
        ) : rentRecords.length > 0 ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Recent rent</p>
            <div className="flex gap-2 flex-wrap">
              {rentRecords.map((r) => (
                <div key={r.id} className={`rounded-lg border px-2.5 py-1.5 text-xs ${r.status === 'PAID' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : r.status === 'OVERDUE' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                  <span className="font-semibold">{formatCurrency(r.amount)}</span>
                  <span className="opacity-75"> · {r.month}{r.paidDate ? ` · paid` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null)}

        {/* Open complaints */}
        {openComplaints > 0 && (
          <button onClick={() => action('full')} className="w-full flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-left hover:bg-red-100 transition-colors">
            <AlertTriangle className="size-4 text-red-600 shrink-0" />
            <span className="text-sm text-red-800 flex-1">{openComplaints} open complaint{openComplaints !== 1 ? 's' : ''} from this tenant</span>
            <Badge className="border-red-200 bg-red-100 text-red-700 text-[10px]">{openComplaints}</Badge>
          </button>
        )}

        {/* Follow-up + notes */}
        {tenant.followUpDate && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock className="size-3.5" />
            <span>Follow-up: <span className="font-medium text-foreground">{formatDate(tenant.followUpDate)}</span>{tenant.followUpNote ? ` — ${tenant.followUpNote}` : ''}</span>
          </div>
        )}
        {(tenant.notes || profile?.notes?.bookingNote || profile?.notes?.tenantNotes) && (
          <div className="rounded-lg bg-muted/50 p-2.5 text-xs text-muted-foreground flex items-start gap-2">
            <StickyNote className="size-3.5 mt-0.5 shrink-0" />
            <span className="line-clamp-2">{tenant.notes || profile?.notes?.bookingNote || profile?.notes?.tenantNotes}</span>
          </div>
        )}

        {/* Quick actions — everything reachable from the popup */}
        <Separator />
        <div className="flex items-center gap-2 flex-wrap pb-1">
          {!isPending && (
            <>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => action('chat')}>
                <MessageCircle className="size-3.5 text-brand-teal" />Chat
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => action('rent')}>
                <IndianRupee className="size-3.5 text-teal-600" />Rent
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => action('move')}>
                <ArrowRightLeft className="size-3.5 text-sky-600" />Move bed
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => action('notes')}>
                <StickyNote className="size-3.5 text-amber-600" />Notes
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => action('kyc')}>
                <ShieldCheck className="size-3.5 text-violet-600" />KYC
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5 text-red-600 hover:bg-red-50" onClick={() => action('delete')}>
                <Trash2 className="size-3.5" />Remove
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="gap-1.5 ml-auto text-brand-teal hover:text-brand-teal hover:bg-brand-teal/10"
            onClick={() => action('full')}
            disabled={isLoading}
            title="Open the full profile page"
          >
            {isLoading && <Loader2 className="size-3.5 animate-spin" />}
            Full profile page
          </Button>
        </div>

      </DialogContent>
    </Dialog>
  );
}
