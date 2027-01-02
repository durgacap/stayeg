'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import {
  MessageSquare, AlertTriangle, Clock, CheckCircle2,
  Wrench, Plus, Send, HelpCircle,
  BookOpen, Headphones, Loader2, ShieldCheck, Eye,
  FileText, Home, Siren,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { staggerContainer, staggerItem, fadeIn, slideUp } from '@/lib/animations';
import OwnerChatCard from '@/components/stayease/chat/owner-chat-card';
import type { ComplaintCategory, ComplaintPriority } from '@/lib/types';

// ---------------------------------------------------------------------------
// FAQ Data
// ---------------------------------------------------------------------------
const FAQ_DATA = [
  { q: 'How do I pay my rent?', a: 'StayEg is 100% free — pay rent directly to your PG via UPI/cash/bank transfer, then record your receipt under My Stay → Pay Rent so your payment history stays complete. Online in-app checkout & card offers are coming soon.' },
  { q: 'What if I want to change my room?', a: 'Contact your PG manager or raise a request through the Support section. Room changes are subject to availability and may require manager approval.' },
  { q: 'How do I check out?', a: 'Provide 30 days advance notice to your PG manager. Your security deposit will be refunded within 15 working days after check-out, subject to deductions.' },
  { q: 'Is my security deposit refundable?', a: 'Yes, the security deposit is fully refundable upon check-out, minus any deductions for damages or unpaid dues. Refunds are processed within 15 working days.' },
  { q: 'How do I report a maintenance issue?', a: 'Tap "Raise Complaint" above, select the category (Maintenance, Cleanliness, etc.), describe the issue, and submit. The PG manager will be notified immediately.' },
  { q: 'Can I have visitors?', a: 'Visitors are allowed during visiting hours (typically 9 AM – 9 PM). Overnight guests require prior approval from the PG manager.' },
  { q: 'What amenities are typically included?', a: 'Most PGs include WiFi, meals, laundry, housekeeping, and power backup. Premium PGs may also have AC, gym, parking, and common rooms. Check your PG listing for details.' },
  { q: 'How do I get my WiFi credentials?', a: 'WiFi credentials are provided during check-in. If you haven\'t received them, raise a complaint under the Maintenance category.' },
];

// ---------------------------------------------------------------------------
// Complaint categories & priorities
// ---------------------------------------------------------------------------
const CATEGORIES: { value: ComplaintCategory; label: string; icon: typeof Wrench }[] = [
  { value: 'MAINTENANCE', label: 'Maintenance', icon: Wrench },
  { value: 'CLEANLINESS', label: 'Cleanliness', icon: HelpCircle },
  { value: 'NOISE', label: 'Noise', icon: AlertTriangle },
  { value: 'SAFETY', label: 'Safety', icon: ShieldCheck },
  { value: 'GENERAL', label: 'General', icon: MessageSquare },
];

const PRIORITIES: { value: ComplaintPriority; label: string; color: string }[] = [
  { value: 'LOW', label: 'Low', color: 'bg-green-100 text-green-700' },
  { value: 'MEDIUM', label: 'Medium', color: 'bg-amber-100 text-amber-700' },
  { value: 'HIGH', label: 'High', color: 'bg-orange-100 text-orange-700' },
  { value: 'URGENT', label: 'Urgent', color: 'bg-red-100 text-red-700' },
];

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; icon: typeof Clock }> = {
    OPEN: { label: 'Open', color: 'bg-red-100 text-red-700', icon: AlertTriangle },
    IN_PROGRESS: { label: 'In Progress', color: 'bg-amber-100 text-amber-700', icon: Clock },
    RESOLVED: { label: 'Resolved', color: 'bg-green-100 text-green-700', icon: CheckCircle2 },
    CLOSED: { label: 'Closed', color: 'bg-gray-100 text-gray-700', icon: Eye },
  };
  const s = map[status] || map.OPEN;
  return (
    <Badge className={`${s.color} text-[10px] px-1.5 py-0.5 border-0 gap-0.5`}>
      <s.icon className="size-2.5" /> {s.label}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantSupport() {
  const { currentUser } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [activePg, setActivePg] = useState<{ id: string; name: string } | null>(null);
  const [complaintDialogOpen, setComplaintDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Complaint form state
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState<ComplaintCategory>('MAINTENANCE');
  const [formPriority, setFormPriority] = useState<ComplaintPriority>('MEDIUM');

  // Load real complaints + the tenant's active PG (for filing new complaints)
  const loadComplaints = useCallback(async () => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch('/api/complaints');
      const data = res.ok ? await res.json() : [];
      setComplaints(Array.isArray(data) ? data : []);

      const bres = await authFetch(`/api/bookings?userId=${currentUser.id}`);
      const bookings = bres.ok ? await bres.json() : [];
      // PENDING free-bookings count as the tenant's current stay — complaints
      // must be fileable from the moment the booking is created.
      const active = Array.isArray(bookings)
        ? bookings.find((b: any) => ['ACTIVE', 'CONFIRMED', 'PENDING'].includes(b.status))
        : null;
      setActivePg(active?.pg ? { id: active.pg.id || active.pg_id, name: active.pg.name } : null);
    } catch {
      setComplaints([]);
      setActivePg(null);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const handleSubmitComplaint = useCallback(async () => {
    if (!formTitle.trim()) {
      toast.error('Please enter a title for your complaint');
      return;
    }
    if (!activePg) {
      toast.error('Complaints are linked to your PG stay — check into a PG first, or use the contact form in Support');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id,
          pgId: activePg.id,
          title: formTitle.trim(),
          description: formDesc.trim(),
          category: formCategory,
          priority: formPriority,
        }),
      });
      if (res.ok) {
        setFormTitle('');
        setFormDesc('');
        setFormCategory('MAINTENANCE');
        setFormPriority('MEDIUM');
        setComplaintDialogOpen(false);
        toast.success('Complaint submitted — your PG will be notified.');
        await loadComplaints();
      } else {
        const err = await res.json().catch(() => null);
        toast.error(err?.error || 'Failed to submit complaint. Please try again.');
      }
    } catch {
      toast.error('Network error — please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [formTitle, formDesc, formCategory, formPriority, currentUser, activePg, loadComplaints]);

  // ---------------------------------------------------------------------------
  // Render: Loading
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="px-4 pt-4 pb-24 space-y-4">
        <Skeleton className="h-8 w-32 rounded-lg" />
        <Skeleton className="h-10 w-full rounded-xl" />
        {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-6 pb-24 space-y-4">
      {/* ---- Header ---- */}
      <motion.div
        variants={fadeIn}
        initial="hidden"
        animate="visible"
        className="flex items-center justify-between"
      >
        <h1 className="text-lg font-bold text-foreground">Support</h1>
        <Button
          size="sm"
          className="h-9 bg-brand-teal hover:bg-brand-deep text-white rounded-xl text-xs font-medium px-4"
          onClick={() => setComplaintDialogOpen(true)}
        >
          <Plus className="size-3.5 mr-1" /> Raise Complaint
        </Button>
      </motion.div>

      {/* ---- FAQ Section ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-0">
            <div className="flex items-center gap-2 px-4 pt-4 pb-2">
              <BookOpen className="size-4 text-brand-teal" />
              <h3 className="text-sm font-bold text-foreground">Frequently Asked Questions</h3>
            </div>
            <Accordion type="single" collapsible className="px-2 pb-2">
              {FAQ_DATA.map((faq, i) => (
                <AccordionItem key={i} value={`faq-${i}`} className="border-border/40">
                  <AccordionTrigger className="text-xs text-foreground font-medium hover:no-underline py-2.5">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-[11px] text-muted-foreground leading-relaxed pb-2.5">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Previous Complaints ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <div className="flex items-center gap-2 mb-2.5">
          <FileText className="size-4 text-brand-teal" />
          <h3 className="text-sm font-bold text-foreground">My Complaints</h3>
          {complaints.length > 0 && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-1">{complaints.length}</Badge>
          )}
        </div>

        {complaints.length > 0 ? (
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="space-y-2.5"
          >
            {complaints.map((c: any) => {
              const catConfig = CATEGORIES.find((cat) => cat.value === c.category);
              const priConfig = PRIORITIES.find((p) => p.value === c.priority);
              return (
                <motion.div key={c.id} variants={staggerItem}>
                  <Card className="border-border/50 shadow-sm overflow-hidden">
                    <CardContent className="p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-semibold text-foreground leading-tight line-clamp-1">{c.title}</h4>
                          {c.description && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{c.description}</p>
                          )}
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-border/50">
                          {catConfig?.label || c.category}
                        </Badge>
                        {priConfig && (
                          <Badge className={`${priConfig.color} text-[9px] px-1.5 py-0 border-0`}>
                            {priConfig.label}
                          </Badge>
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto">
                          {c.created_at && !Number.isNaN(new Date(c.created_at).getTime())
                            ? format(parseISO(String(c.created_at)), 'dd MMM')
                            : 'Recent'}
                        </span>
                      </div>
                      {c.resolution && (
                        <div className="mt-2 p-2 rounded-lg bg-green-50 border border-green-200/30">
                          <p className="text-[10px] text-green-700 font-medium">Resolution: {c.resolution}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <Card className="border-dashed border-2 border-border/60">
            <CardContent className="p-5 flex flex-col items-center text-center">
              <div className="size-12 rounded-2xl bg-muted flex items-center justify-center mb-3">
                <MessageSquare className="size-6 text-muted-foreground" />
              </div>
              <p className="text-xs text-muted-foreground">No complaints raised yet</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2.5 h-8 text-xs rounded-lg"
                onClick={() => setComplaintDialogOpen(true)}
              >
                <Plus className="size-3 mr-1" /> Raise a Complaint
              </Button>
            </CardContent>
          </Card>
        )}
      </motion.div>

      {/* ---- Chat with PG owner ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
        <OwnerChatCard currentUserId={currentUser?.id || ''} />
      </motion.div>

      {/* ---- Emergency Contacts ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card className="border-red-200/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Siren className="size-4 text-red-600" />
              <h3 className="text-sm font-bold text-foreground">Emergency Contacts</h3>
            </div>
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-red-50/50">
                <div className="size-8 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                  <Headphones className="size-3.5 text-red-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground">StayEg Support</p>
                  <p className="text-[11px] text-muted-foreground">In-app support &amp; feedback — our team reads every message</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  { label: 'Police', num: '100' },
                  { label: 'Ambulance', num: '108' },
                  { label: 'Women Help', num: '1091' },
                  { label: 'Fire', num: '101' },
                ].map((em) => (
                  <a
                    key={em.num}
                    href={`tel:${em.num}`}
                    className="rounded-xl border border-red-200/70 bg-white dark:bg-card px-3 py-2 text-center hover:bg-red-50 transition-colors"
                  >
                    <p className="text-[10px] text-muted-foreground">{em.label}</p>
                    <p className="text-sm font-bold text-red-600">{em.num}</p>
                  </a>
                ))}
              </div>
              {activePg && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-red-50/50">
                  <div className="size-8 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                    <Home className="size-3.5 text-red-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground">Your PG: {activePg.name}</p>
                    <p className="text-[11px] text-muted-foreground">Raise a complaint above — the PG is notified instantly</p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Raise Complaint Dialog ---- */}
      <Dialog open={complaintDialogOpen} onOpenChange={setComplaintDialogOpen}>
        <DialogContent className="max-w-[90vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Raise Complaint</DialogTitle>
            <DialogDescription className="text-xs">Describe your issue and we&apos;ll notify the PG manager</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label className="text-xs font-medium mb-1.5 block">Title *</Label>
              <Input
                placeholder="E.g., WiFi not working in my room"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="h-9 text-sm rounded-lg"
              />
            </div>
            <div>
              <Label className="text-xs font-medium mb-1.5 block">Description</Label>
              <Textarea
                placeholder="Provide more details about the issue..."
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                rows={3}
                className="text-sm rounded-lg resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Category</Label>
                <Select value={formCategory} onValueChange={(v) => setFormCategory(v as ComplaintCategory)}>
                  <SelectTrigger className="h-9 text-xs rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat.value} value={cat.value} className="text-xs">
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium mb-1.5 block">Priority</Label>
                <Select value={formPriority} onValueChange={(v) => setFormPriority(v as ComplaintPriority)}>
                  <SelectTrigger className="h-9 text-xs rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p.value} value={p.value} className="text-xs">
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter className="mt-2">
            {!activePg && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 w-full">
                Complaints are linked to your PG stay. Once you check into a PG you can raise issues here — or use the contact form below.
              </p>
            )}
            <Button variant="outline" onClick={() => setComplaintDialogOpen(false)} className="h-9 text-xs rounded-lg">
              Cancel
            </Button>
            <Button
              onClick={handleSubmitComplaint}
              disabled={submitting || !formTitle.trim() || !activePg}
              className="h-9 text-xs bg-brand-teal hover:bg-brand-deep text-white rounded-lg"
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <Send className="size-3.5 mr-1" />}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
