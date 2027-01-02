'use client';

/**
 * StayEg HQ — Offers, Reviews & Requests (Company OS).
 *
 * Central durable intake view fed live from GET /api/admin/submissions:
 *   1. 1-Year Free Offers  — first 1,000 PG owners + T&C consent audit
 *   2. Reviews & Feedback  — tenants, owners, and public/landing submissions
 *   3. Contact & Requests  — general contact form & ledger fallback messages
 *   4. Guest CRM & Chats   — guest_visitor_leads + public assistant chat turns
 */

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles, MessageSquareHeart, Mail, Phone, MapPin, BedDouble,
  Star, ShieldCheck, RefreshCw, Inbox, Users, MessageSquare, CheckCircle2,
  Loader2, Search, Clock,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { authFetch } from '@/lib/api-client';
import { useAppStore } from '@/store/use-app-store';
import { cn } from '@/lib/utils';

interface OfferRow {
  id: string;
  ownerName: string;
  pgName: string;
  area: string;
  phone: string;
  email: string;
  totalBeds: number;
  claimCode: string;
  subscriptionStatus: string;
  status: string;
  whyJoin: string;
  consentData: boolean | null;
  consentTerms: boolean | null;
  source: string;
  createdAt: string | null;
}

interface FeedbackRow {
  id: string;
  userName: string;
  userEmail: string;
  userRole: string;
  category: string;
  rating: number | null;
  message: string;
  area: string;
  source: string;
  createdAt: string | null;
}

interface ContactRow {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  source: string;
  createdAt: string | null;
}

interface GuestLeadRow {
  id: string;
  visitorId: string;
  fullName: string;
  email: string;
  phone: string;
  areaOfInterest: string;
  sourceAction: string;
  targetPgName: string;
  notes: string;
  lastActiveAt: string | null;
}

interface PublicChatRow {
  sessionId: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone: string;
  intent: string;
  city: string;
  pageUrl: string;
  lastUserMessage: string;
  lastReply: string;
  notes: string;
  updatedAt: string | null;
}

interface SubmissionsPayload {
  success: boolean;
  offers: OfferRow[];
  feedback: FeedbackRow[];
  contacts: ContactRow[];
  guestLeads: GuestLeadRow[];
  publicChats: PublicChatRow[];
  counts: {
    offers: number;
    offersNew: number;
    feedback: number;
    feedbackTenants: number;
    feedbackOwners: number;
    contacts: number;
    guestLeads: number;
    publicChats: number;
  };
}

const OFFER_STATUS_OPTIONS = [
  { value: 'NEW_APPLICATION', label: 'New', className: 'bg-amber-500/10 text-amber-700 border-amber-500/20' },
  { value: 'CONTACTED', label: 'Contacted', className: 'bg-sky-500/10 text-sky-700 border-sky-500/20' },
  { value: 'VERIFIED', label: 'Verified', className: 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' },
  { value: 'ONBOARDED', label: 'Onboarded', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' },
  { value: 'REJECTED', label: 'Rejected', className: 'bg-rose-500/10 text-rose-700 border-rose-500/20' },
];

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roleBadge(role: string) {
  const r = role.toUpperCase();
  if (r === 'TENANT') return { label: 'Tenant', cls: 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' };
  if (r === 'PG_OWNER' || r === 'OWNER') return { label: 'PG Owner', cls: 'bg-amber-500/10 text-amber-700 border-amber-500/20' };
  if (r === 'ADMIN') return { label: 'Admin', cls: 'bg-purple-500/10 text-purple-700 border-purple-500/20' };
  return { label: 'Public / Guest', cls: 'bg-muted text-muted-foreground border-transparent' };
}

export function AdminSubmissionsView() {
  const queryClient = useQueryClient();
  const showToast = useAppStore((s) => s.showToast);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'TENANT' | 'OWNER' | 'GUEST'>('ALL');

  const { data, isLoading, isFetching, refetch } = useQuery<SubmissionsPayload>({
    queryKey: ['admin-submissions'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/submissions');
      if (!res.ok) throw new Error('Failed to load submissions');
      return res.json();
    },
    refetchInterval: 30_000,
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await authFetch('/api/admin/submissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-submissions'] });
      showToast('Application status updated');
    },
    onError: () => showToast('Could not update status', 'error'),
  });

  const q = search.trim().toLowerCase();

  const offers = useMemo(() => {
    const list = data?.offers || [];
    if (!q) return list;
    return list.filter((o) =>
      `${o.ownerName} ${o.pgName} ${o.area} ${o.phone} ${o.email} ${o.claimCode}`.toLowerCase().includes(q)
    );
  }, [data?.offers, q]);

  const feedback = useMemo(() => {
    const list = data?.feedback || [];
    return list.filter((f) => {
      if (roleFilter === 'TENANT' && f.userRole !== 'TENANT') return false;
      if (roleFilter === 'OWNER' && !['PG_OWNER', 'OWNER'].includes(f.userRole)) return false;
      if (roleFilter === 'GUEST' && ['TENANT', 'PG_OWNER', 'OWNER', 'ADMIN'].includes(f.userRole)) return false;
      if (!q) return true;
      return `${f.userName} ${f.userEmail} ${f.category} ${f.message}`.toLowerCase().includes(q);
    });
  }, [data?.feedback, roleFilter, q]);

  const contacts = useMemo(() => {
    const list = data?.contacts || [];
    if (!q) return list;
    return list.filter((c) => `${c.name} ${c.email} ${c.subject} ${c.message}`.toLowerCase().includes(q));
  }, [data?.contacts, q]);

  const guestLeads = useMemo(() => {
    const list = data?.guestLeads || [];
    if (!q) return list;
    return list.filter((g) => `${g.fullName} ${g.email} ${g.phone} ${g.areaOfInterest} ${g.targetPgName} ${g.notes}`.toLowerCase().includes(q));
  }, [data?.guestLeads, q]);

  const publicChats = useMemo(() => {
    const list = data?.publicChats || [];
    if (!q) return list;
    return list.filter((c) => `${c.visitorName} ${c.visitorEmail} ${c.visitorPhone} ${c.intent} ${c.lastUserMessage}`.toLowerCase().includes(q));
  }, [data?.publicChats, q]);

  const counts = data?.counts || {
    offers: 0,
    offersNew: 0,
    feedback: 0,
    feedbackTenants: 0,
    feedbackOwners: 0,
    contacts: 0,
    guestLeads: 0,
    publicChats: 0,
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-amber-500/20 bg-amber-500/[0.03]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground">1-Yr Free Offers</span>
              <Sparkles className="size-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold tabular-nums">{counts.offers}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">{counts.offersNew} new · First 1,000 PGs (*T&C)</p>
          </CardContent>
        </Card>
        <Card className="border-brand-teal/20 bg-brand-teal/[0.03]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground">Reviews & Feedback</span>
              <MessageSquareHeart className="size-4 text-brand-teal" />
            </div>
            <p className="text-2xl font-bold tabular-nums">{counts.feedback}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {counts.feedbackTenants} tenants · {counts.feedbackOwners} owners
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground">Contact Requests</span>
              <Mail className="size-4 text-sky-600" />
            </div>
            <p className="text-2xl font-bold tabular-nums">{counts.contacts}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Direct inquiries & messages</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground">Guest Leads & Chats</span>
              <Users className="size-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold tabular-nums">{counts.guestLeads + counts.publicChats}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {counts.guestLeads} CRM leads · {counts.publicChats} chats
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter / Refresh Bar */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, PG, phone, email, claim ID..."
            className="pl-8 h-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5 self-start sm:self-auto">
          <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />
          Refresh Intake
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : (
        <Tabs defaultValue="offers" className="space-y-4">
          <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/60 p-1">
            <TabsTrigger value="offers" className="gap-1.5">
              <Sparkles className="size-3.5" /> 1-Yr Free Offers ({offers.length})
            </TabsTrigger>
            <TabsTrigger value="feedback" className="gap-1.5">
              <MessageSquareHeart className="size-3.5" /> Reviews & Feedback ({feedback.length})
            </TabsTrigger>
            <TabsTrigger value="contacts" className="gap-1.5">
              <Inbox className="size-3.5" /> Contact Requests ({contacts.length})
            </TabsTrigger>
            <TabsTrigger value="crm" className="gap-1.5">
              <MessageSquare className="size-3.5" /> Guest CRM & Chats ({guestLeads.length + publicChats.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: 1-YEAR FREE OFFERS */}
          <TabsContent value="offers" className="space-y-3">
            {offers.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Sparkles className="size-9 mx-auto mb-2 opacity-40" />
                  <p className="font-medium text-foreground">No 1-year free offer applications yet</p>
                  <p className="text-xs mt-1">Submissions from the landing page and pricing banner appear here instantly with T&C consent audit.</p>
                </CardContent>
              </Card>
            ) : (
              offers.map((o) => {
                const st = OFFER_STATUS_OPTIONS.find((x) => x.value === o.status) || OFFER_STATUS_OPTIONS[0];
                return (
                  <Card key={o.id} className="hover:border-brand-teal/40 transition-colors">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-foreground">{o.pgName || 'Unnamed PG'}</p>
                            <Badge variant="outline" className="font-mono text-[11px]">{o.claimCode}</Badge>
                            {o.consentTerms && (
                              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/20 gap-1 text-[11px]">
                                <ShieldCheck className="size-3" /> T&C Agreed
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Owner: <span className="font-medium text-foreground">{o.ownerName}</span>
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground pt-0.5">
                            <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {o.area || '—'}</span>
                            <span className="inline-flex items-center gap-1"><BedDouble className="size-3" /> {o.totalBeds} beds</span>
                            <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 hover:text-brand-teal"><Phone className="size-3" /> {o.phone}</a>
                            <a href={`mailto:${o.email}`} className="inline-flex items-center gap-1 hover:text-brand-teal"><Mail className="size-3" /> {o.email}</a>
                            <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {fmtDate(o.createdAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Select
                            value={o.status}
                            onValueChange={(value) => statusMutation.mutate({ id: o.id, status: value })}
                            disabled={statusMutation.isPending}
                          >
                            <SelectTrigger className={cn('h-8 w-36 text-xs font-semibold border', st.className)}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {OFFER_STATUS_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {statusMutation.isPending && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                        </div>
                      </div>

                      {o.whyJoin && (
                        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-foreground/90">
                          <span className="font-semibold text-muted-foreground mr-1.5">Why join:</span>
                          {o.whyJoin}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* TAB 2: REVIEWS & FEEDBACK */}
          <TabsContent value="feedback" className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {([
                { key: 'ALL', label: 'All' },
                { key: 'TENANT', label: 'Tenants' },
                { key: 'OWNER', label: 'PG Owners' },
                { key: 'GUEST', label: 'Public / Guests' },
              ] as const).map((chip) => (
                <button
                  key={chip.key}
                  onClick={() => setRoleFilter(chip.key)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    roleFilter === chip.key
                      ? 'bg-brand-teal text-white'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {feedback.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <MessageSquareHeart className="size-9 mx-auto mb-2 opacity-40" />
                  <p className="font-medium text-foreground">No reviews or feedback match this filter</p>
                  <p className="text-xs mt-1">All tenant, owner, and landing-page feedback submissions are recorded here.</p>
                </CardContent>
              </Card>
            ) : (
              feedback.map((f) => {
                const rb = roleBadge(f.userRole);
                return (
                  <Card key={f.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-foreground">{f.userName}</span>
                          <Badge variant="outline" className={cn('text-[11px]', rb.cls)}>{rb.label}</Badge>
                          <Badge variant="outline" className="text-[11px]">{f.category.replace(/_/g, ' ')}</Badge>
                          {f.rating ? (
                            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
                              <Star className="size-3.5 fill-amber-400 text-amber-400" /> {f.rating}/5
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[11px] text-muted-foreground">{fmtDate(f.createdAt)}</span>
                      </div>
                      <p className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{f.message}</p>
                      {(f.userEmail || f.area) && (
                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          {f.userEmail && <a href={`mailto:${f.userEmail}`} className="hover:text-brand-teal">{f.userEmail}</a>}
                          {f.area && <span>{f.area}</span>}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* TAB 3: CONTACT REQUESTS */}
          <TabsContent value="contacts" className="space-y-3">
            {contacts.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Inbox className="size-9 mx-auto mb-2 opacity-40" />
                  <p className="font-medium text-foreground">No contact requests yet</p>
                  <p className="text-xs mt-1">Messages submitted through the Contact Us page appear here automatically.</p>
                </CardContent>
              </Card>
            ) : (
              contacts.map((c) => (
                <Card key={c.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm">{c.subject}</span>
                        <Badge variant="outline" className="text-[11px]">{c.source === 'ledger' ? 'Ledger Backup' : 'Direct'}</Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{fmtDate(c.createdAt)}</span>
                    </div>
                    <p className="text-sm text-foreground/90 whitespace-pre-wrap">{c.message}</p>
                    <p className="text-xs text-muted-foreground">
                      From <span className="font-medium text-foreground">{c.name}</span> · <a href={`mailto:${c.email}`} className="hover:text-brand-teal">{c.email}</a>
                    </p>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* TAB 4: GUEST CRM & PUBLIC CHATS */}
          <TabsContent value="crm" className="space-y-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Users className="size-4 text-brand-teal" /> Guest Visitor Leads ({guestLeads.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {guestLeads.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">No guest CRM leads captured yet.</p>
                ) : (
                  guestLeads.map((g) => (
                    <div key={g.id} className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{g.fullName}</span>
                          {g.sourceAction && <Badge variant="outline" className="text-[10px]">{g.sourceAction}</Badge>}
                          {g.areaOfInterest && <span className="text-xs text-muted-foreground">· {g.areaOfInterest}</span>}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          {g.phone && <span>{g.phone}</span>}
                          {g.email && <span>{g.email}</span>}
                          {g.targetPgName && <span className="text-foreground/80">PG: {g.targetPgName}</span>}
                        </div>
                        {g.notes && <p className="text-xs text-muted-foreground">{g.notes}</p>}
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">{fmtDate(g.lastActiveAt)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <MessageSquare className="size-4 text-amber-600" /> Recorded Public Assistant Chats ({publicChats.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {publicChats.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">No mirrored public assistant conversations yet.</p>
                ) : (
                  publicChats.map((c) => (
                    <div key={c.sessionId} className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{c.visitorName || 'Anonymous Visitor'}</span>
                          <Badge variant="outline" className="text-[10px]">{c.intent}</Badge>
                          {(c.visitorEmail || c.visitorPhone) && (
                            <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-500/20 gap-1">
                              <CheckCircle2 className="size-2.5" /> Contact Captured
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">{fmtDate(c.updatedAt)}</span>
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                        {c.visitorPhone && <span>{c.visitorPhone}</span>}
                        {c.visitorEmail && <span>{c.visitorEmail}</span>}
                        {c.city && <span>{c.city}</span>}
                      </div>
                      {c.lastUserMessage && (
                        <p className="text-xs text-foreground/90 bg-muted/50 rounded px-2.5 py-1.5">
                          <span className="font-semibold text-muted-foreground mr-1">Last message:</span>
                          {c.lastUserMessage}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
