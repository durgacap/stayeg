'use client';

/**
 * OwnerClaimPage — "Take Control of Your PG" / "Verify Your Listing"
 * ==================================================================
 * Public owner-facing onboarding for the 2400+ unverified directory PGs.
 *
 * Flow (3 simple steps, no account required):
 *   1. Find your PG — search by PG name, area, or the phone listed on it
 *      (fast-track: enter your unique StayEg owner code STG-… if you have one).
 *   2. Confirm the listing is yours.
 *   3. Submit the simple claim form (name + phone; email optional).
 *
 * The StayEg operations team then verifies ownership (2–3 working days),
 * flips the listing to VERIFIED and grants the owner dashboard access.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Search, Building2, MapPin, Phone, ShieldCheck, BadgeCheck, ArrowRight, ArrowLeft,
  Clock3, FileCheck2, KeyRound, Mail, User, Loader2, CircleAlert, CircleCheckBig, Sparkles, Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAppStore } from '@/store/use-app-store';
import { toast } from '@/lib/toast';

// ---------------------------------------------------------------------------

interface ClaimListing {
  id: string;
  name: string;
  area: string;
  address: string;
  directoryStatus: string;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  VERIFIED: { label: 'Verified', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLAIMED: { label: 'Claimed', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VERIFY_REQUESTED: { label: 'Verification requested', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  UNVERIFIED: { label: 'Not verified yet', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const STEPS = [
  { icon: Search, title: 'Find your PG', text: 'Search by PG name, area, or the phone number listed on your property. No account needed.' },
  { icon: FileCheck2, title: 'Submit claim', text: 'Fill one simple form — your name and phone. Took control request reaches our team instantly.' },
  { icon: ShieldCheck, title: 'We verify ownership', text: 'Our team calls you and confirms ownership against the listing record within 2–3 working days.' },
  { icon: KeyRound, title: 'Take control', text: 'Your PG gets the Verified badge, real rent and info go live, and you manage everything from the owner dashboard.' },
];

// ---------------------------------------------------------------------------

export default function OwnerClaimPage() {
  const setCurrentView = useAppStore((s) => s.setCurrentView);
  const currentUser = useAppStore((s) => s.currentUser);

  // step machine: 'find' → 'form' → 'done'
  const [step, setStep] = useState<'find' | 'form' | 'done'>('find');

  // find state
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<ClaimListing[]>([]);
  const [selected, setSelected] = useState<ClaimListing | null>(null);

  // fast-track owner code
  const [showCode, setShowCode] = useState(false);
  const [ownerCode, setOwnerCode] = useState('');

  // form state
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRole, setCRole] = useState<'OWNER' | 'MANAGER' | 'RELATIVE'>('OWNER');
  const [formCode, setFormCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (currentUser) {
      setCName((p) => p || currentUser.name || '');
      setCPhone((p) => p || currentUser.phone || '');
      setCEmail((p) => p || currentUser.email || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }, [step]);

  const searchListings = useCallback(async () => {
    const q = query.trim();
    if (q.length < 3) {
      toast.error('Enter at least 3 characters — PG name, area, or phone');
      return;
    }
    setSearching(true);
    setSearched(false);
    try {
      const res = await fetch(`/api/pg-directory/claim?q=${encodeURIComponent(q)}`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Search failed');
      setResults(payload.listings || []);
      setSearched(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  }, [query]);

  const pickListing = (l: ClaimListing) => {
    setSelected(l);
    setFormCode('');
    setStep('form');
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const submitClaim = async () => {
    if (!selected) return;
    if (cName.trim().length < 2) { toast.error('Please enter your full name'); return; }
    if (!/^\d{10}$/.test(cPhone.replace(/\D/g, '').slice(-10))) { toast.error('Enter a valid 10-digit mobile number'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/pg-directory/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directoryId: selected.id,
          ownerName: cName,
          phone: cPhone,
          email: cEmail || undefined,
          role: cRole,
          claimCode: formCode.trim() || undefined,
          message: 'Owner claim from Take Control page',
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to submit claim');
      setDoneMsg(payload.message || 'Claim submitted. StayEg will verify your ownership and contact you within 2–3 working days.');
      setStep('done');
      toast.success('Claim submitted!');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to submit claim');
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // FAST-TRACK: owner code lookup (no search) — goes straight to the form
  // ---------------------------------------------------------------------------
  const useCodeDirectly = () => {
    if (ownerCode.trim().length < 8) { toast.error('Enter your owner code (format STG-XXXXXXXXXXXX)'); return; }
    // The code resolves server-side at submit time; jump to form with a
    // placeholder listing and let the API resolve by code.
    setSelected({ id: '', name: 'Resolving from owner code…', area: '', address: '', directoryStatus: 'UNVERIFIED' });
    setFormCode(ownerCode.trim().toUpperCase());
    setStep('form');
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12">
      {/* ---------------- Hero ---------------- */}
      <section className="text-center mb-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <Badge className="mb-4 bg-brand-teal/10 text-brand-teal border border-brand-teal/20 gap-1.5" variant="outline">
            <Sparkles className="size-3" /> For PG Owners — 100% Free during launch
          </Badge>
          <h1 className="text-2xl md:text-4xl font-bold tracking-tight">
            Take Control of Your PG on StayEg
          </h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-2xl mx-auto">
            Your property may already be listed in the StayEg directory. Claim it, verify it,
            and manage it — real rent, real photos, direct tenant enquiries. Zero brokerage, zero listing fee.
          </p>
        </motion.div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section aria-label="How claiming works" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-10">
        {STEPS.map((s, i) => (
          <motion.div
            key={s.title}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07, duration: 0.35 }}
            className="rounded-2xl border border-border/60 bg-card p-4"
          >
            <div className="flex items-center gap-2 mb-2">
              <span className="rounded-lg bg-brand-teal/10 p-2"><s.icon className="size-4 text-brand-teal" /></span>
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Step {i + 1}</span>
            </div>
            <p className="text-sm font-semibold">{s.title}</p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{s.text}</p>
          </motion.div>
        ))}
      </section>

      {/* ---------------- Step: FIND ---------------- */}
      {step === 'find' && (
        <motion.section
          key="find"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          aria-label="Find your PG"
          className="rounded-2xl border border-border/60 bg-card p-5 md:p-7 shadow-sm"
        >
          <h2 className="text-lg font-semibold">Step 1 — Find your PG</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Search the StayEg directory for your property. Try your PG name (e.g. &ldquo;Sri Sai PG&rdquo;), your area
            (e.g. &ldquo;Koramangala&rdquo;), or the phone number visitors see on the listing.
          </p>

          <form
            className="mt-4 flex flex-col sm:flex-row gap-2"
            onSubmit={(e) => { e.preventDefault(); searchListings(); }}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="PG name, area, or phone number"
                aria-label="Search for your PG"
                className="pl-9 h-11"
              />
            </div>
            <Button type="submit" disabled={searching} className="h-11 gap-2">
              {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              {searching ? 'Searching…' : 'Find my PG'}
            </Button>
          </form>

          {/* fast-track owner code */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              className="text-xs font-semibold text-brand-teal hover:underline inline-flex items-center gap-1"
            >
              <KeyRound className="size-3.5" />
              {showCode ? 'Hide owner code option' : 'I have a StayEg owner code (from onboarding SMS/letter)'}
            </button>
            {showCode && (
              <div className="mt-3 rounded-xl border border-dashed border-brand-teal/40 bg-brand-teal/5 p-3.5">
                <Label htmlFor="owner-code" className="text-xs">StayEg owner code</Label>
                <div className="mt-1.5 flex flex-col sm:flex-row gap-2">
                  <Input
                    id="owner-code"
                    value={ownerCode}
                    onChange={(e) => setOwnerCode(e.target.value.toUpperCase())}
                    placeholder="STG-XXXXXXXXXXXX"
                    className="font-mono h-10"
                  />
                  <Button type="button" variant="outline" onClick={useCodeDirectly} className="h-10 shrink-0">Use code</Button>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">Codes are the fastest track — verification completes without a phone confirmation call.</p>
              </div>
            )}
          </div>

          {/* results */}
          {searched && (
            <div className="mt-5">
              <Separator className="mb-4" />
              {results.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center">
                  <CircleAlert className="mx-auto size-8 text-muted-foreground/60" />
                  <p className="mt-2 text-sm font-medium">No matching PG found</p>
                  <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                    Try a shorter search — just the first word of your PG name or your area. Still nothing?
                    Your PG may not be listed yet — <button onClick={() => setCurrentView('CONTACT')} className="text-brand-teal font-semibold hover:underline">contact our team</button> to add it.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">
                    {results.length} match{results.length > 1 ? 'es' : ''} — is this your PG?
                  </p>
                  <ul className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {results.map((l) => {
                      const badge = STATUS_BADGE[l.directoryStatus] || STATUS_BADGE.UNVERIFIED;
                      return (
                        <li key={l.id}>
                          <button
                            onClick={() => pickListing(l)}
                            className="w-full text-left rounded-xl border border-border/60 bg-background p-3.5 flex items-center gap-3 hover:border-brand-teal/50 hover:bg-brand-teal/5 transition-colors"
                          >
                            <span className="rounded-lg bg-brand-teal/10 p-2 shrink-0"><Building2 className="size-4 text-brand-teal" /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold truncate">{l.name}</span>
                              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="size-3 shrink-0" /> {[l.area, l.address].filter(Boolean).join(' · ') || '—'}
                              </span>
                            </span>
                            <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>{badge.label}</span>
                            <ArrowRight className="size-4 text-muted-foreground shrink-0" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          )}
        </motion.section>
      )}

      {/* ---------------- Step: FORM ---------------- */}
      {step === 'form' && (
        <motion.section
          key="form"
          ref={formRef}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          aria-label="Claim form"
          className="rounded-2xl border border-border/60 bg-card p-5 md:p-7 shadow-sm"
        >
          <div className="flex items-center gap-2 mb-1">
            <Button variant="ghost" size="sm" onClick={() => { setStep('find'); setSelected(null); }} className="gap-1 px-2">
              <ArrowLeft className="size-4" /> Back
            </Button>
          </div>
          <h2 className="text-lg font-semibold">Step 2 — Confirm your claim</h2>

          {selected && selected.id && (
            <div className="mt-3 rounded-xl border border-border/60 bg-background p-3.5 flex items-center gap-3">
              <span className="rounded-lg bg-brand-teal/10 p-2"><Building2 className="size-4 text-brand-teal" /></span>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{selected.name}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="size-3" /> {[selected.area, selected.address].filter(Boolean).join(' · ') || '—'}</p>
              </div>
            </div>
          )}
          {selected && !selected.id && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-center gap-3">
              <KeyRound className="size-4 text-amber-600 shrink-0" />
              <p className="text-xs text-amber-800">Submitting with owner code <span className="font-mono font-semibold">{formCode}</span> — we resolve your listing automatically.</p>
            </div>
          )}

          <div className="mt-5 grid gap-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="oc-name">Your full name <span className="text-rose-500">*</span></Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
                  <Input id="oc-name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="As on your property records" className="pl-9 h-11" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="oc-phone">Mobile number <span className="text-rose-500">*</span></Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
                  <Input id="oc-phone" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="10-digit mobile" inputMode="tel" className="pl-9 h-11" />
                </div>
                <p className="text-[11px] text-muted-foreground">Our team calls this number to verify ownership.</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="oc-role">Your relation to the PG</Label>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Relation to property">
                  {([['OWNER', 'I am the owner'], ['MANAGER', 'Manager / caretaker'], ['RELATIVE', 'Family member']] as const).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={cRole === v}
                      onClick={() => setCRole(v)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${cRole === v ? 'border-brand-teal bg-brand-teal/10 text-brand-teal' : 'border-border/60 text-muted-foreground hover:border-brand-teal/40'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="oc-email">Email (optional)</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
                  <Input id="oc-email" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="you@example.com" className="pl-9 h-11" />
                </div>
              </div>
            </div>

            {selected?.id && (
              <div className="space-y-1.5">
                <Label htmlFor="oc-code">StayEg owner code (optional — faster verification)</Label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
                  <Input id="oc-code" value={formCode} onChange={(e) => setFormCode(e.target.value.toUpperCase())} placeholder="STG-XXXXXXXXXXXX" className="pl-9 font-mono h-11" />
                </div>
                <p className="text-[11px] text-muted-foreground">Only if you received one. Everyone else is verified via a quick phone confirmation.</p>
              </div>
            )}

            <Button onClick={submitClaim} disabled={submitting} className="h-12 text-sm gap-2 mt-1">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              {submitting ? 'Submitting claim…' : 'Take control of this PG'}
            </Button>
            <p className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5 text-center">
              <Lock className="size-3 shrink-0" />
              Your details are used only for ownership verification. See our{' '}
              <button onClick={() => setCurrentView('PRIVACY')} className="text-brand-teal font-semibold hover:underline">Privacy Policy</button> and{' '}
              <button onClick={() => setCurrentView('TERMS')} className="text-brand-teal font-semibold hover:underline">Terms</button>.
            </p>
          </div>
        </motion.section>
      )}

      {/* ---------------- Step: DONE ---------------- */}
      {step === 'done' && (
        <motion.section
          key="done"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          aria-label="Claim submitted"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center"
        >
          <CircleCheckBig className="mx-auto size-12 text-emerald-600" />
          <h2 className="mt-4 text-xl font-bold">Claim submitted successfully</h2>
          <p className="mt-2 text-sm text-emerald-900/80 max-w-md mx-auto">{doneMsg}</p>
          <div className="mt-6 grid sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto">
            {[
              { icon: Clock3, t: 'Within 24h', d: 'Our team reviews your claim' },
              { icon: Phone, t: 'Phone check', d: 'Quick call to confirm ownership' },
              { icon: BadgeCheck, t: 'Verified badge', d: 'Real rent & info go live' },
            ].map((x) => (
              <div key={x.t} className="rounded-xl bg-white/80 border border-emerald-200/60 p-3">
                <x.icon className="size-4 text-emerald-600" />
                <p className="mt-1.5 text-xs font-bold text-emerald-900">{x.t}</p>
                <p className="text-[11px] text-emerald-900/70">{x.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => setCurrentView('TENANT_EXPLORE')}>Browse PGs</Button>
            <Button onClick={() => { setStep('find'); setSelected(null); setQuery(''); setResults([]); setSearched(false); }}>
              Claim another PG
            </Button>
          </div>
        </motion.section>
      )}

      {/* ---------------- Trust strip ---------------- */}
      <section aria-label="Owner benefits" className="mt-10 grid sm:grid-cols-3 gap-3">
        {[
          { icon: BadgeCheck, t: 'Verified badge', d: 'Verified listings rank higher and convert up to 3× more tenant enquiries.' },
          { icon: Building2, t: 'Free owner dashboard', d: 'Tenants, rent, complaints, QR check-ins — all from your phone. First year free for launch owners.' },
          { icon: ShieldCheck, t: 'No brokerage, ever', d: 'We connect tenants directly. You keep 100% of your rent — StayEg never takes a cut.' },
        ].map((x) => (
          <div key={x.t} className="rounded-2xl border border-border/60 bg-card p-4">
            <x.icon className="size-5 text-brand-teal" />
            <p className="mt-2 text-sm font-semibold">{x.t}</p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{x.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
