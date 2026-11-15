'use client';

/**
 * FeedbackPage — app feedback & suggestions from StayEg users.
 * The product team reads every response; popular suggestions are prioritised
 * in upcoming updates. Also shows the user's previous submissions.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, MessageSquareHeart, Lightbulb, Bug, CreditCard, UsersRound, Rocket, PenLine, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { authFetch, isDemoMode } from '@/lib/api-client';
import { toast } from '@/lib/toast';

const CATEGORIES = [
  { value: 'GENERAL', label: 'General feedback', icon: MessageSquareHeart },
  { value: 'FEATURE_REQUEST', label: 'Feature suggestion', icon: Lightbulb },
  { value: 'COMMUNITY', label: 'Community building', icon: UsersRound },
  { value: 'PAYMENTS', label: 'Payments & rent', icon: CreditCard },
  { value: 'APP_UPDATES', label: 'App updates', icon: Rocket },
  { value: 'BUG', label: 'Report an issue', icon: Bug },
  { value: 'UX_DESIGN', label: 'Design & ease of use', icon: PenLine },
];

const STATUS_META: Record<string, { label: string; className: string }> = {
  NEW: { label: 'Received', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  REVIEWING: { label: 'Under review', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  PLANNED: { label: 'Planned', className: 'bg-brand-teal/10 text-brand-teal border-brand-teal/30' },
  DONE: { label: 'Shipped', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

interface MyFeedback { id: string; category: string; rating: number | null; message: string; status: string; createdAt: string }

export default function FeedbackPage() {
  const { goBack, setCurrentView, isLoggedIn, currentUser } = useAppStore();
  const [category, setCategory] = useState('GENERAL');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myFeedback, setMyFeedback] = useState<MyFeedback[] | null>(null);

  useEffect(() => {
    if (currentUser) { setName(currentUser.name || ''); setEmail(currentUser.email || ''); }
  }, [currentUser]);

  const loadMine = useCallback(async () => {
    if (!isLoggedIn || isDemoMode()) return;
    try {
      const res = await authFetch('/api/app-feedback');
      if (res.ok) {
        const d = await res.json();
        setMyFeedback(d.feedback || []);
      }
    } catch { /* silent */ }
  }, [isLoggedIn]);

  useEffect(() => { loadMine(); }, [loadMine]);

  const submit = async () => {
    if (!message.trim()) { toast.error('Please write your feedback first'); return; }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/app-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, rating, message, name, email, wantsUpdates: true }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to submit');
      toast.success('Thank you! Your feedback reached the StayEg product team.');
      setMessage('');
      await loadMine();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to submit feedback');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="@container max-w-3xl mx-auto px-4 md:px-6 py-4 md:py-6 space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={goBack} aria-label="Go back"><ArrowLeft className="size-4" /></Button>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2"><MessageSquareHeart className="size-5 text-brand-teal" /> Feedback &amp; Suggestions</h1>
          <p className="text-xs text-muted-foreground">Help us build the StayEg you want. Every response is read by the product team.</p>
        </div>
      </div>

      {/* Hero strip */}
      <div className="rounded-2xl border border-brand-teal/30 bg-gradient-to-br from-brand-teal/10 to-transparent p-4 md:p-5">
        <p className="text-sm font-semibold">What would make StayEg perfect for you?</p>
        <p className="mt-1 text-xs text-muted-foreground">
          We&apos;re actively building community features, rent-payment benefits and app updates. Suggest ideas, report issues, or tell us what to improve — the most requested items ship first.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCurrentView('POLLS')}><Sparkles className="size-3.5" /> Vote in What&apos;s Next polls</Button>
        </div>
      </div>

      {/* Form */}
      <div className="rounded-2xl border border-border/60 bg-card p-4 md:p-6 space-y-4">
        <div className="space-y-1.5">
          <Label>What is your feedback about?</Label>
          <div className="grid grid-cols-2 @2xl:grid-cols-4 gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                onClick={() => setCategory(c.value)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors ${category === c.value ? 'border-brand-teal bg-brand-teal/10 text-brand-teal' : 'border-border/60 text-muted-foreground hover:border-brand-teal/50'}`}
                aria-pressed={category === c.value}
              >
                <c.icon className="size-4" />
                <span className="text-[11px] font-medium leading-tight">{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Overall, how do you like StayEg so far?</Label>
          <div className="flex gap-1.5" role="radiogroup" aria-label="App rating">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setRating(s)}
                aria-label={`${s} star${s > 1 ? 's' : ''}`}
                className="rounded-xl border border-border/60 px-3.5 py-2 transition-colors"
                style={{ backgroundColor: s <= rating ? 'rgba(20,184,166,0.12)' : undefined, borderColor: s <= rating ? 'rgba(20,184,166,0.4)' : undefined }}
              >
                <span className="text-sm">{s <= rating ? '★' : '☆'}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fb-msg">Your feedback / suggestion</Label>
          <Textarea id="fb-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} placeholder="e.g. I'd love a roommate-finder for my area, and easier filters for food preference…" />
          <p className="text-[10px] text-muted-foreground text-right">{message.length}/2000</p>
        </div>

        {!isLoggedIn && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="fb-name">Name (optional)</Label><Input id="fb-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="fb-email">Email (optional)</Label><Input id="fb-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="For updates on your suggestion" /></div>
          </div>
        )}

        <Button className="w-full sm:w-auto" onClick={submit} disabled={submitting}>{submitting ? 'Sending…' : 'Submit feedback'}</Button>
      </div>

      {/* My submissions */}
      {isLoggedIn && !isDemoMode() && (
        <div className="rounded-2xl border border-border/60 bg-card p-4 md:p-6">
          <h2 className="text-sm font-semibold mb-3">Your previous responses</h2>
          {myFeedback === null ? (
            <div className="space-y-2">{[...Array(2)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
          ) : myFeedback.length === 0 ? (
            <p className="text-xs text-muted-foreground">No responses yet — your first one will appear here.</p>
          ) : (
            <ul className="space-y-2.5">
              {myFeedback.map((f) => {
                const meta = STATUS_META[f.status] || STATUS_META.NEW;
                const cat = CATEGORIES.find((c) => c.value === f.category);
                return (
                  <li key={f.id} className="rounded-xl border border-border/50 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold flex items-center gap-1.5">{cat ? <cat.icon className="size-3.5 text-brand-teal" /> : null}{cat?.label || f.category}</p>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${meta.className}`}>{meta.label}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground line-clamp-3">{f.message}</p>
                    <p className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                      {f.status === 'NEW' ? <Clock className="size-3" /> : <CheckCircle2 className="size-3" />}
                      {new Date(f.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
