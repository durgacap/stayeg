'use client';

/**
 * Founding-member offer claim form — "1,000 PG owners get their first year free".
 * Animated, multi-step, legally consented. Persists via POST /api/offer-claim
 * (owner_activation_leads + audit ledger). No fake contact details anywhere.
 */

import { useRef, useState } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Building2, User, MapPin, Phone, Mail, BedDouble,
  Sparkles, ShieldCheck, CheckCircle2, Copy, PartyPopper, HeartHandshake,
  FileCheck, Loader2, MessageSquareHeart, BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { useAppStore } from '@/store/use-app-store';

const fadeIn = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
  transition: { duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] as const },
};

function FadeIn({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-30px' });
  return (
    <motion.div ref={ref} initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }} transition={{ duration: 0.45, delay, ease: 'easeOut' }} className={className}>
      {children}
    </motion.div>
  );
}

type FormState = {
  ownerName: string; pgName: string; area: string; phone: string; email: string;
  totalBeds: string; whyJoin: string; consentData: boolean; consentTerms: boolean;
  website: string; // honeypot
};

const INITIAL: FormState = {
  ownerName: '', pgName: '', area: '', phone: '', email: '',
  totalBeds: '', whyJoin: '', consentData: false, consentTerms: false, website: '',
};

const WHY_OPTIONS = [
  'I want to fill my empty beds',
  'I want to manage rent & tenants properly',
  'I want my PG to be listed publicly',
  'I want to grow my PG business digitally',
  'I am just exploring what StayEg offers',
];

export default function ClaimOfferPage() {
  const { setCurrentView, showToast } = useAppStore();
  const [step, setStep] = useState(0); // 0 intro, 1 form, 2 success
  const [form, setForm] = useState<FormState>(INITIAL);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ claimCode: string; duplicate?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => { const n = { ...e }; delete n[key as string]; return n; });
  };

  const stepProgress = step === 0 ? 8 : step === 1 ? 55 : 100;

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (form.ownerName.trim().length < 2) e.ownerName = 'Please enter your full name';
    if (form.pgName.trim().length < 2) e.pgName = 'Please enter your PG name';
    if (form.area.trim().length < 2) e.area = 'Please enter the area or locality';
    if (form.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter a valid 10-digit mobile number';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) e.email = 'Enter a valid email address';
    const beds = Number(form.totalBeds);
    if (!beds || beds < 1 || beds > 5000) e.totalBeds = 'Enter your total bed count (1-5000)';
    if (form.whyJoin.trim().length < 10) e.whyJoin = 'Tell us briefly why you want to join';
    if (!form.consentData) e.consentData = 'Consent is required';
    if (!form.consentTerms) e.consentTerms = 'Please accept to continue';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) {
      showToast('Please fix the highlighted fields');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/offer-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: form.ownerName.trim(),
          pgName: form.pgName.trim(),
          area: form.area.trim(),
          phone: form.phone.trim(),
          email: form.email.trim().toLowerCase(),
          totalBeds: Number(form.totalBeds),
          whyJoin: form.whyJoin.trim(),
          consentData: form.consentData,
          consentTerms: form.consentTerms,
          website: form.website,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResult({ claimCode: data.claimCode, duplicate: data.duplicate });
        setStep(2);
        showToast(data.duplicate ? 'You have already applied — here is your claim ID.' : 'Application received!');
      } else if (res.status === 400 && data.errors) {
        setErrors(data.errors);
        showToast('Please fix the highlighted fields');
      } else {
        showToast(data.error || 'Could not submit. Please try again.');
      }
    } catch {
      showToast('Network error — please try again');
    }
    setSubmitting(false);
  };

  const copyCode = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.claimCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-deep/[0.03] via-brand-teal/[0.05] to-background">
      {/* progress bar */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border/40">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => (step === 1 ? setStep(0) : setCurrentView('LANDING'))} aria-label="Go back" className="rounded-xl">
            <ArrowLeft className="size-5" />
          </Button>
          <div className="flex-1">
            <Progress value={stepProgress} className="h-1.5" aria-label="Form progress" />
          </div>
          <span className="text-xs font-medium text-muted-foreground min-w-[64px] text-right">
            {step === 0 ? 'Offer' : step === 1 ? `${step}/2` : 'Done'}
          </span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 pb-16">
        <AnimatePresence mode="wait">
          {/* ══════════ STEP 0 · INTRO ══════════ */}
          {step === 0 && (
            <motion.div key="intro" {...fadeIn} className="pt-8">
              <div className="text-center">
                <motion.div
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="mx-auto mb-4 inline-flex items-center justify-center size-16 rounded-3xl bg-gradient-to-br from-brand-deep to-brand-teal shadow-xl shadow-brand-teal/25"
                >
                  <PartyPopper className="size-8 text-white" aria-hidden="true" />
                </motion.div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  1,000 PG owners get their <span className="text-brand-teal">first year free</span>
                </h1>
                <p className="mt-2 text-sm sm:text-base text-muted-foreground max-w-lg mx-auto leading-relaxed">
                  StayEg is onboarding its founding owners in Bangalore. Apply below — tell us why you want in.
                  We verify every application manually and onboard approved owners with a personal walkthrough.
                </p>
              </div>

              <FadeIn delay={0.1} className="mt-7 grid sm:grid-cols-3 gap-3">
                {[
                  { icon: Sparkles, t: 'Full owner platform', d: 'PGs, rooms & beds, tenants, rent records, QR check-ins' },
                  { icon: BadgeCheck, t: 'Claim your listing', d: 'Already listed? Claim it and get your own claim ID' },
                  { icon: HeartHandshake, t: 'Direct tenants', d: 'Real enquiries from tenants — zero brokerage, zero agents' },
                ].map((f, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.08 }}
                    className="rounded-2xl border border-border/60 bg-card p-4 text-left"
                  >
                    <f.icon className="size-5 text-brand-teal mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold">{f.t}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{f.d}</p>
                  </motion.div>
                ))}
              </FadeIn>

              <FadeIn delay={0.3} className="mt-7">
                <Button
                  onClick={() => setStep(1)}
                  className="w-full h-13 h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold rounded-2xl shadow-lg shadow-brand-teal/25"
                >
                  Apply for the free year <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
                </Button>
                <p className="mt-3 text-xs text-muted-foreground text-center">
                  *Terms &amp; Conditions apply. Every application is verified manually and recorded in our onboarding system.
                </p>
                <p className="mt-2 text-xs text-center">
                  <button
                    type="button"
                    onClick={() => setCurrentView('OWNER_CLAIM')}
                    className="text-brand-teal font-semibold hover:underline"
                  >
                    Already listed in our 2,400+ directory? Claim your existing PG →
                  </button>
                </p>
              </FadeIn>
            </motion.div>
          )}

          {/* ══════════ STEP 1 · FORM ══════════ */}
          {step === 1 && (
            <motion.div key="form" {...fadeIn} className="pt-6">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Join the founding owners</h1>
              <p className="text-sm text-muted-foreground mt-1">All fields are required — they let us verify and contact you about your PG.</p>

              <div className="mt-6 space-y-4">
                {/* identity */}
                <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <User className="size-3.5" aria-hidden="true" /> About you
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="ownerName">Your full name *</Label>
                    <Input id="ownerName" value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder="e.g. Ramesh Kumar" className="h-11 rounded-xl" autoComplete="name" />
                    {errors.ownerName && <p className="text-xs text-destructive">{errors.ownerName}</p>}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="pgName" className="flex items-center gap-1.5"><Building2 className="size-3.5 text-muted-foreground" aria-hidden="true" /> PG name *</Label>
                      <Input id="pgName" value={form.pgName} onChange={(e) => set('pgName', e.target.value)} placeholder="e.g. Sri Sai Comforts PG" className="h-11 rounded-xl" />
                      {errors.pgName && <p className="text-xs text-destructive">{errors.pgName}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="area" className="flex items-center gap-1.5"><MapPin className="size-3.5 text-muted-foreground" aria-hidden="true" /> Area / locality *</Label>
                      <Input id="area" value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="e.g. Koramangala, Bangalore" className="h-11 rounded-xl" />
                      {errors.area && <p className="text-xs text-destructive">{errors.area}</p>}
                    </div>
                  </div>
                </div>

                {/* contact */}
                <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Phone className="size-3.5" aria-hidden="true" /> How we reach you
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="phone">Mobile number *</Label>
                      <div className="flex items-center gap-0 rounded-xl border border-border overflow-hidden h-11 focus-within:border-brand-teal focus-within:ring-2 focus-within:ring-brand-teal/20 transition-all">
                        <span className="px-3 h-full bg-muted/60 border-r border-border text-sm text-muted-foreground">+91</span>
                        <Input
                          id="phone" type="tel" inputMode="numeric" maxLength={10}
                          value={form.phone}
                          onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="98765 43210" className="border-0 focus-visible:ring-0 h-full rounded-none"
                        />
                      </div>
                      {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="flex items-center gap-1.5"><Mail className="size-3.5 text-muted-foreground" aria-hidden="true" /> Email *</Label>
                      <Input id="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" className="h-11 rounded-xl" autoComplete="email" />
                      {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="totalBeds" className="flex items-center gap-1.5"><BedDouble className="size-3.5 text-muted-foreground" aria-hidden="true" /> Total beds across your PG(s) *</Label>
                    <Input id="totalBeds" type="number" min={1} max={5000} value={form.totalBeds} onChange={(e) => set('totalBeds', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 24" className="h-11 rounded-xl" inputMode="numeric" />
                    {errors.totalBeds && <p className="text-xs text-destructive">{errors.totalBeds}</p>}
                  </div>
                </div>

                {/* why join */}
                <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <MessageSquareHeart className="size-3.5" aria-hidden="true" /> Why do you want to join?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {WHY_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => set('whyJoin', opt)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                          form.whyJoin === opt
                            ? 'bg-brand-teal text-white border-brand-teal shadow-sm'
                            : 'bg-background text-muted-foreground border-border hover:border-brand-teal/40 hover:text-foreground'
                        }`}
                        aria-pressed={form.whyJoin === opt}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <Textarea
                    value={form.whyJoin}
                    onChange={(e) => set('whyJoin', e.target.value)}
                    placeholder="Pick a quick option above or write your own answer — a line or two is enough."
                    className="min-h-[84px] rounded-xl"
                    aria-label="Why you want to join StayEg"
                  />
                  {errors.whyJoin && <p className="text-xs text-destructive">{errors.whyJoin}</p>}
                </div>

                {/* consent */}
                <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5" aria-hidden="true" /> Consent
                  </p>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <Checkbox checked={form.consentData} onCheckedChange={(v) => set('consentData', v === true)} className="mt-0.5" />
                    <span className="text-sm leading-relaxed text-foreground/90">
                      I allow StayEg to store my details and contact me about this application.
                    </span>
                  </label>
                  {errors.consentData && <p className="text-xs text-destructive">{errors.consentData}</p>}
                  <label className="flex items-start gap-3 cursor-pointer">
                    <Checkbox checked={form.consentTerms} onCheckedChange={(v) => set('consentTerms', v === true)} className="mt-0.5" />
                    <span className="text-sm leading-relaxed text-foreground/90">
                      I agree to StayEg&apos;s{' '}
                      <button type="button" className="text-brand-teal underline underline-offset-2" onClick={() => setCurrentView('TERMS')}>Terms</button>
                      {' '}and{' '}
                      <button type="button" className="text-brand-teal underline underline-offset-2" onClick={() => setCurrentView('PRIVACY')}>Privacy Policy</button>.
                    </span>
                  </label>
                  {errors.consentTerms && <p className="text-xs text-destructive">{errors.consentTerms}</p>}
                </div>

                {/* honeypot (hidden from humans) */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="website">Website</label>
                  <input id="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} />
                </div>

                <Button
                  onClick={submit}
                  disabled={submitting}
                  className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold rounded-2xl shadow-lg shadow-brand-teal/25"
                >
                  {submitting ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <FileCheck className="size-4 mr-1.5" aria-hidden="true" />}
                  {submitting ? 'Submitting…' : 'Submit application'}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ══════════ STEP 2 · SUCCESS ══════════ */}
          {step === 2 && result && (
            <motion.div key="done" {...fadeIn} className="pt-10 text-center">
              <motion.div
                initial={{ scale: 0.6, rotate: -8 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 240, damping: 14 }}
                className="mx-auto mb-5 inline-flex items-center justify-center size-20 rounded-full bg-emerald-500/15"
              >
                <CheckCircle2 className="size-10 text-emerald-500" aria-hidden="true" />
              </motion.div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                {result.duplicate ? 'You are already on the list!' : 'Application received!'}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                {result.duplicate
                  ? 'These details were already submitted. Here is your claim ID again — keep it safe.'
                  : 'Our team reviews every application manually. Save your claim ID below — quote it in any conversation about your onboarding.'}
              </p>

              <button
                onClick={copyCode}
                className="group mt-6 inline-flex items-center gap-3 rounded-2xl border-2 border-dashed border-brand-teal/50 bg-brand-teal/[0.06] px-6 py-4 hover:bg-brand-teal/[0.1] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                aria-label={`Claim ID ${result.claimCode} — click to copy`}
              >
                <span className="text-left">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Your claim ID</span>
                  <span className="block text-xl font-extrabold tracking-wider text-brand-teal">{result.claimCode}</span>
                </span>
                {copied ? <CheckCircle2 className="size-5 text-emerald-500" aria-hidden="true" /> : <Copy className="size-5 text-muted-foreground group-hover:text-brand-teal" aria-hidden="true" />}
              </button>
              <p className="mt-2 text-xs text-muted-foreground">{copied ? 'Copied to clipboard' : 'Tap to copy'}</p>

              <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
                <Button variant="outline" onClick={() => setCurrentView('LANDING')} className="rounded-xl">
                  Back to home
                </Button>
                <Button onClick={() => setCurrentView('BLOG_LIST')} className="rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal text-white">
                  Read the owner guides <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
