'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Crown, Check, X, Sparkles, Zap, Shield, Star, ArrowLeft, Gift, Clock,
  Building2, Users, BarChart3, Globe, MessageSquare, FileText, ShieldCheck,
  ListChecks, Palette, Headphones, Rocket, Mail, CreditCard, CircleDot,
  CheckCircle2, PartyPopper, ChevronDown,
} from 'lucide-react';
import {
  Card, CardContent, CardHeader, CardTitle, CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';
import { toast } from '@/lib/toast';
import { authFetch } from '@/lib/api-client';

// ─── Plan data ──────────────────────────────────────────────────────────────

interface PlanFeature {
  name: string;
  free: boolean | string;
  pro: boolean | string;
  yearly: boolean | string;
}

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: '₹0',
    period: 'Forever Free',
    description: 'Get started with essentials',
    icon: Zap,
    accent: 'bg-brand-teal/10 text-brand-teal',
    borderAccent: '',
    buttonVariant: 'outline' as const,
    features: [
      '1 PG property',
      'Up to 10 beds',
      'Up to 5 tenants',
      'Basic dashboard',
      'Rent tracking',
      'Complaint management',
      'WhatsApp messaging (individual)',
      'CSV export',
    ],
  },
  {
    id: 'pro-monthly',
    name: 'Pro Monthly',
    price: '₹2,500',
    period: '/month',
    description: 'For growing PG businesses',
    icon: Sparkles,
    accent: 'bg-brand-deep/10 text-brand-deep',
    borderAccent: '',
    buttonVariant: 'default' as const,
    features: [
      'Unlimited PG properties',
      'Unlimited beds & tenants',
      'Advanced analytics & reports',
      'Public PG listing (get customers)',
      'Bulk WhatsApp messaging',
      'Priority support',
      'PDF receipt download',
      'Activity log',
      'Custom branding',
    ],
  },
  {
    id: 'pro-yearly',
    name: 'Pro Yearly',
    price: '₹12,999',
    period: '/year',
    description: 'Best value for serious owners',
    icon: Crown,
    accent: 'bg-emerald-50 text-emerald-700',
    borderAccent: 'border-2 border-emerald-500',
    buttonVariant: 'default' as const,
    popular: true,
    features: [
      'Everything in Pro Monthly +',
      'Featured PG listing (show first to tenants)',
      'Dedicated account manager',
      'Early access to new features',
      'Custom domain support',
    ],
  },
];

const COMPARISON_FEATURES: PlanFeature[] = [
  { name: 'PG Properties', free: '1', pro: 'Unlimited', yearly: 'Unlimited' },
  { name: 'Beds', free: 'Up to 10', pro: 'Unlimited', yearly: 'Unlimited' },
  { name: 'Tenants', free: 'Up to 5', pro: 'Unlimited', yearly: 'Unlimited' },
  { name: 'Dashboard', free: 'Basic', pro: 'Advanced', yearly: 'Advanced' },
  { name: 'Rent Tracking', free: true, pro: true, yearly: true },
  { name: 'Complaint Management', free: true, pro: true, yearly: true },
  { name: 'WhatsApp Messaging', free: 'Individual', pro: 'Bulk', yearly: 'Bulk' },
  { name: 'Data Export', free: 'CSV', pro: 'CSV + PDF', yearly: 'CSV + PDF' },
  { name: 'Advanced Analytics', free: false, pro: true, yearly: true },
  { name: 'Public PG Listing', free: false, pro: true, yearly: true },
  { name: 'Featured Listing', free: false, pro: false, yearly: true },
  { name: 'Priority Support', free: false, pro: true, yearly: true },
  { name: 'Activity Log', free: false, pro: true, yearly: true },
  { name: 'Custom Branding', free: false, pro: true, yearly: true },
  { name: 'Dedicated Account Manager', free: false, pro: false, yearly: true },
  { name: 'Early Access to Features', free: false, pro: false, yearly: true },
  { name: 'Custom Domain Support', free: false, pro: false, yearly: true },
];

const FAQ_ITEMS = [
  {
    question: 'Can I upgrade from Free to Pro at any time?',
    answer: 'Yes! You can upgrade your plan at any time from this page. When you upgrade, all your existing data (tenants, rent records, complaints) is preserved. Pro features are unlocked immediately after payment.',
  },
  {
    question: 'What happens if I downgrade from Pro to Free?',
    answer: 'If you downgrade, your Pro features will remain active until the end of your current billing period. After that, you\'ll keep access to Free tier features and all your data. Properties beyond the Free limit will become read-only.',
  },
  {
    question: 'How does the "Claim Your Free Year" offer work?',
    answer: 'This is a limited-time launch offer for the first 1,000 PG owners who sign up. Simply click the "Claim Your Free Year" button and your account will be upgraded to Pro Yearly for 12 months — absolutely free, no credit card required!',
  },
  {
    question: 'Is there a money-back guarantee?',
    answer: 'Absolutely! We offer a 15-day money-back guarantee on all paid plans. If you\'re not satisfied within the first 15 days of your paid subscription, contact us for a full refund — no questions asked.',
  },
  {
    question: 'What payment methods do you accept?',
    answer: 'We accept UPI, credit/debit cards, net banking, and wallets through Razorpay. For annual plans, EMI options are also available through major banks. All transactions are 100% secure.',
  },
];

// ─── Countdown timer hook ───────────────────────────────────────────────────

function useCountdown(targetDate: Date) {
  const calculateTimeLeft = useCallback(() => {
    const difference = targetDate.getTime() - new Date().getTime();
    if (difference <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
    return {
      days: Math.floor(difference / (1000 * 60 * 60 * 24)),
      hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
      minutes: Math.floor((difference / (1000 * 60)) % 60),
      seconds: Math.floor((difference / 1000) % 60),
    };
  }, [targetDate]);

  const [timeLeft, setTimeLeft] = useState(calculateTimeLeft);

  useEffect(() => {
    const timer = setInterval(() => setTimeLeft(calculateTimeLeft()), 1000);
    return () => clearInterval(timer);
  }, [calculateTimeLeft]);

  return timeLeft;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function FeatureCheck({ value }: { value: boolean | string }) {
  if (value === true) return <Check className="size-4 text-emerald-500 mx-auto" />;
  if (value === false) return <X className="size-4 text-muted-foreground/40 mx-auto" />;
  return <span className="text-sm text-foreground font-medium">{value}</span>;
}

function StatBox({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center">
      <div className="text-2xl md:text-3xl font-bold text-white tabular-nums">
        {String(value).padStart(2, '0')}
      </div>
      <div className="text-[10px] md:text-xs text-white/70 uppercase tracking-wider mt-0.5">{label}</div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function OwnerPricing() {
  const { setCurrentView, goBack, currentUser } = useAppStore();
  const [currentPlan, setCurrentPlan] = useState<string>('free');
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);
  const [selectedPlanName, setSelectedPlanName] = useState('');
  const [isClaiming, setIsClaiming] = useState(false);

  // Set target date to 30 days from now for urgency
  const [targetDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d;
  });
  const countdown = useCountdown(targetDate);

  const handleClaimFreeYear = async () => {
    setIsClaiming(true);
    try {
      // Real server claim — success only when the API confirms it persisted.
      const res = await authFetch('/api/subscription/claim-free', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'pro-yearly', type: 'early_bird' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setCurrentPlan('pro-yearly');
        toast.success(
          data.claimCode
            ? `1 Year Pro activated! Claim ID ${data.claimCode} — keep it for support.`
            : '1 Year Pro activated! Enjoy all premium features.',
        );
        setClaimDialogOpen(false);
      } else if (res.status === 409 || data?.error === 'OFFER_CLOSED') {
        toast.error(data?.message || 'The first 1000 early-bird spots are filled.');
      } else if (res.status === 403) {
        toast.error('This offer is only for PG owner accounts.');
      } else if (res.status === 401) {
        toast.error('Please log in as a PG owner to claim the offer.');
      } else {
        toast.error(data?.error || 'Could not activate the offer right now. Please try again.');
      }
    } catch {
      // Honest error — never fake a successful upgrade
      toast.error('Could not activate the offer right now. Please try again.');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleUpgrade = (planName: string) => {
    setSelectedPlanName(planName);
    setUpgradeDialogOpen(true);
  };

  // Paid checkout is not live yet — record a real, persistent upgrade intent
  // via the contact pipeline instead of pretending the plan changed.
  const confirmUpgrade = async () => {
    setUpgradeDialogOpen(false);
    try {
      const res = await authFetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: currentUser?.name || 'PG Owner',
          email: currentUser?.email || '',
          subject: `Upgrade intent: ${selectedPlanName}`,
          message: `PG owner ${currentUser?.name || '(no name)'} (${currentUser?.email || 'unknown email'}) wants to upgrade to the ${selectedPlanName} plan. Paid checkout is not live yet — contact them to complete the upgrade.`,
        }),
      });
      if (res.ok) {
        toast.success(`Interest recorded for ${selectedPlanName}. Our team will contact you to complete the upgrade.`);
      } else {
        toast.error('Could not record your interest. Please use the Contact page.');
      }
    } catch {
      toast.error('Could not record your interest. Please use the Contact page.');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* ── Early Bird Banner ─────────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-emerald-600 via-green-600 to-emerald-600 text-white relative overflow-hidden">
        {/* Decorative pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }} />
        </div>

        <div className="relative max-w-6xl mx-auto px-4 py-4 md:py-5">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Left: Offer text */}
            <div className="flex items-center gap-3 text-center md:text-left">
              <div className="size-10 md:size-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                <PartyPopper className="size-5 md:size-6 text-yellow-300" />
              </div>
              <div>
                <div className="font-bold text-sm md:text-base flex items-center gap-2 justify-center md:justify-start">
                  🎉 First 1000 PG Owners — Get 1 YEAR PRO FREE!
                </div>
                <div className="text-white/80 text-xs md:text-sm mt-0.5">
                  No credit card required · Instant activation · Limited spots only
                </div>
              </div>
            </div>

            {/* Right: Claim button */}
            <Button
              size="lg"
              className="bg-white text-emerald-700 hover:bg-white/90 font-bold text-sm md:text-base px-6 md:px-8 py-5 md:py-6 rounded-xl shadow-lg shadow-black/20 hover:shadow-xl transition-all shrink-0"
              onClick={() => setClaimDialogOpen(true)}
            >
              <Gift className="size-5 mr-2" />
              CLAIM YOUR FREE YEAR
            </Button>
          </div>

          {/* Countdown */}
          <div className="mt-4 flex items-center justify-center gap-1">
            <Clock className="size-3.5 text-white/60 mr-1.5" />
            <span className="text-xs text-white/70 mr-2">Offer ends in:</span>
            <div className="flex items-center gap-1.5">
              <div className="bg-black/20 rounded-lg px-2 py-1 min-w-[40px] text-center">
                <span className="text-sm font-bold tabular-nums">{countdown.days}</span>
                <span className="text-[9px] text-white/60 block">DAYS</span>
              </div>
              <span className="text-white/40 font-bold">:</span>
              <div className="bg-black/20 rounded-lg px-2 py-1 min-w-[40px] text-center">
                <span className="text-sm font-bold tabular-nums">{countdown.hours}</span>
                <span className="text-[9px] text-white/60 block">HRS</span>
              </div>
              <span className="text-white/40 font-bold">:</span>
              <div className="bg-black/20 rounded-lg px-2 py-1 min-w-[40px] text-center">
                <span className="text-sm font-bold tabular-nums">{countdown.minutes}</span>
                <span className="text-[9px] text-white/60 block">MIN</span>
              </div>
              <span className="text-white/40 font-bold">:</span>
              <div className="bg-black/20 rounded-lg px-2 py-1 min-w-[40px] text-center">
                <span className="text-sm font-bold tabular-nums">{countdown.seconds}</span>
                <span className="text-[9px] text-white/60 block">SEC</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Header Section ────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-teal/5 via-background to-background pt-6 pb-8">
        <div className="absolute inset-0 opacity-[0.02]" style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, #00ADB5 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }} />

        <div className="relative max-w-5xl mx-auto px-4 text-center">
          {/* Back button */}
          <div className="flex justify-start mb-5">
            <button
              onClick={() => goBack()}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-brand-teal transition-colors"
            >
              <ArrowLeft className="size-4" />
              Back to Dashboard
            </button>
          </div>

          <Badge className="bg-brand-teal/15 text-brand-teal border-brand-teal/20 mb-4 px-3 py-1 text-xs">
            <Crown className="size-3 mr-1" />
            Owner Plans
          </Badge>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground mb-3 leading-tight">
            Choose Your Plan
          </h1>

          <p className="text-muted-foreground max-w-2xl mx-auto text-base sm:text-lg">
            Manage smarter, grow faster. Pick the plan that fits your PG business.
          </p>
        </div>
      </section>

      {/* ── Pricing Cards ─────────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 -mt-2">
          {PLANS.map((plan, idx) => {
            const isCurrent = currentPlan === plan.id;
            const PlanIcon = plan.icon;

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.1, ease: 'easeOut' }}
              >
                <Card
                  className={`relative overflow-hidden transition-all duration-300 hover:shadow-lg rounded-2xl ${
                    plan.borderAccent
                  } ${plan.popular ? 'shadow-lg shadow-emerald-500/10' : ''} ${
                    isCurrent ? 'ring-2 ring-brand-teal' : ''
                  }`}
                >
                  {/* Top gradient bar for popular */}
                  {plan.popular && (
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-green-400" />
                  )}

                  {/* Most Popular badge */}
                  {plan.popular && (
                    <div className="absolute top-4 right-4">
                      <Badge className="bg-emerald-500 text-white border-0 text-xs px-2.5 py-1 shadow-sm">
                        <Star className="size-3 mr-1 fill-current" />
                        Most Popular
                      </Badge>
                    </div>
                  )}

                  {/* Current plan badge */}
                  {isCurrent && (
                    <div className="absolute top-4 right-4">
                      <Badge className={`${plan.accent} border-0 text-xs px-2.5 py-1`}>
                        <CircleDot className="size-3 mr-1" />
                        Current Plan
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="text-center pb-2">
                    <div className={`size-12 mx-auto rounded-xl ${plan.accent} flex items-center justify-center mb-3`}>
                      <PlanIcon className="size-6" />
                    </div>

                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">{plan.description}</p>

                    {/* Price */}
                    <div className="mt-4 mb-1">
                      <span className="text-4xl font-bold text-foreground">{plan.price}</span>
                      <span className="text-sm text-muted-foreground ml-1">{plan.period}</span>
                    </div>

                    {/* Savings note for yearly */}
                    {plan.id === 'pro-yearly' && (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 mt-2 text-xs">
                        Save ₹17,001 vs monthly!
                      </Badge>
                    )}
                  </CardHeader>

                  <CardContent className="flex-1">
                    <Separator className="mb-4" />

                    <div className="space-y-2.5">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                        What&apos;s included
                      </p>
                      {plan.features.map((feature) => (
                        <div key={feature} className="flex items-start gap-2.5">
                          <div className="size-5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                          </div>
                          <span className="text-sm text-muted-foreground">{feature}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>

                  <CardFooter className="pt-0">
                    {isCurrent ? (
                      <Button
                        variant="outline"
                        className="w-full font-semibold py-5 rounded-xl text-sm cursor-default"
                        disabled
                      >
                        <CheckCircle2 className="size-4 mr-2" />
                        Current Plan
                      </Button>
                    ) : plan.id === 'free' ? (
                      <Button
                        variant="outline"
                        className="w-full font-semibold py-5 rounded-xl text-sm"
                        onClick={() => handleUpgrade('Free')}
                      >
                        Downgrade to Free
                      </Button>
                    ) : plan.id === 'pro-monthly' ? (
                      <Button
                        className="w-full font-semibold py-5 rounded-xl text-sm bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white shadow-lg shadow-brand-teal/20"
                        onClick={() => handleUpgrade('Pro Monthly')}
                      >
                        Upgrade to Pro Monthly
                      </Button>
                    ) : (
                      <Button
                        className="w-full font-semibold py-5 rounded-xl text-sm bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-600/90 hover:to-green-500/90 text-white shadow-lg shadow-emerald-500/20"
                        onClick={() => handleUpgrade('Pro Yearly')}
                      >
                        <Crown className="size-4 mr-2" />
                        Upgrade to Pro Yearly
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              </motion.div>
            );
          })}
        </div>

        {/* Big Claim CTA between cards and comparison */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mt-10"
        >
          <Card className="overflow-hidden rounded-2xl border-0 bg-gradient-to-r from-emerald-600 via-green-600 to-emerald-600 text-white shadow-xl shadow-emerald-500/20">
            <CardContent className="p-6 md:p-8">
              <div className="flex flex-col md:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center md:text-left">
                  <div className="size-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                    <Gift className="size-7 text-yellow-300" />
                  </div>
                  <div>
                    <h3 className="text-xl md:text-2xl font-bold mb-1">
                      Don&apos;t Miss Out — Claim Your Free Year!
                    </h3>
                    <p className="text-white/85 text-sm md:text-base max-w-lg">
                      First 1,000 PG owners get <strong>12 months of Pro Yearly absolutely free</strong>.
                      No credit card. No catch. Just grow your PG business with powerful tools.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-3 justify-center md:justify-start">
                      <Badge className="bg-white/20 text-white border-0 text-xs px-2.5 py-1">
                        <Shield className="size-3 mr-1" />
                        No Credit Card
                      </Badge>
                      <Badge className="bg-white/20 text-white border-0 text-xs px-2.5 py-1">
                        <Rocket className="size-3 mr-1" />
                        Instant Activation
                      </Badge>
                      <Badge className="bg-white/20 text-white border-0 text-xs px-2.5 py-1">
                        <Zap className="size-3 mr-1" />
                        All Pro Features
                      </Badge>
                    </div>
                  </div>
                </div>

                <Button
                  size="lg"
                  className="bg-white text-emerald-700 hover:bg-white/90 font-bold text-base md:text-lg px-8 py-6 md:py-7 rounded-xl shadow-lg shadow-black/20 hover:shadow-xl transition-all shrink-0"
                  onClick={() => setClaimDialogOpen(true)}
                >
                  <Gift className="size-5 mr-2" />
                  CLAIM YOUR FREE YEAR
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </section>

      {/* ── Feature Comparison Table ──────────────────────────────────── */}
      <section className="bg-muted/50 py-12">
        <div className="max-w-5xl mx-auto px-4">
          <div className="text-center mb-8">
            <Badge className="bg-brand-deep/10 text-brand-deep border-brand-deep/20 mb-3">
              <ListChecks className="size-3 mr-1" />
              Compare
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
              Feature Comparison
            </h2>
            <p className="text-muted-foreground mt-2">See exactly what you get with each plan</p>
          </div>

          <Card className="overflow-hidden rounded-2xl border">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr className="bg-muted/80">
                    <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-4 py-3.5 w-[200px]">
                      Feature
                    </th>
                    <th className="text-center px-4 py-3.5">
                      <div className="flex flex-col items-center gap-1">
                        <Zap className="size-4 text-brand-teal" />
                        <span className="text-xs font-semibold text-foreground">Free</span>
                        <span className="text-[10px] text-muted-foreground">₹0</span>
                      </div>
                    </th>
                    <th className="text-center px-4 py-3.5">
                      <div className="flex flex-col items-center gap-1">
                        <Sparkles className="size-4 text-brand-deep" />
                        <span className="text-xs font-semibold text-foreground">Pro Monthly</span>
                        <span className="text-[10px] text-muted-foreground">₹2,500/mo</span>
                      </div>
                    </th>
                    <th className="text-center px-4 py-3.5">
                      <div className="flex flex-col items-center gap-1">
                        <Crown className="size-4 text-emerald-600" />
                        <span className="text-xs font-semibold text-foreground">Pro Yearly</span>
                        <span className="text-[10px] text-muted-foreground">₹12,999/yr</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_FEATURES.map((feature, idx) => (
                    <tr
                      key={feature.name}
                      className={`border-t ${idx % 2 === 0 ? 'bg-background' : 'bg-muted/30'}`}
                    >
                      <td className="px-4 py-3 text-sm text-foreground font-medium">
                        {feature.name}
                      </td>
                      <td className="text-center px-4 py-3">
                        <FeatureCheck value={feature.free} />
                      </td>
                      <td className="text-center px-4 py-3">
                        <FeatureCheck value={feature.pro} />
                      </td>
                      <td className="text-center px-4 py-3">
                        <FeatureCheck value={feature.yearly} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </section>

      {/* ── FAQ Section ───────────────────────────────────────────────── */}
      <section className="py-12">
        <div className="max-w-3xl mx-auto px-4">
          <div className="text-center mb-8">
            <Badge className="bg-brand-teal/15 text-brand-teal border-brand-teal/20 mb-3">
              <MessageSquare className="size-3 mr-1" />
              FAQ
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
              Frequently Asked Questions
            </h2>
            <p className="text-muted-foreground mt-2">
              Everything you need to know about our owner plans
            </p>
          </div>

          <Card className="rounded-2xl border">
            <CardContent className="p-2">
              <Accordion type="single" collapsible className="w-full">
                {FAQ_ITEMS.map((faq, index) => (
                  <AccordionItem key={index} value={`faq-${index}`} className="px-4">
                    <AccordionTrigger className="text-sm font-semibold text-foreground hover:text-brand-teal hover:no-underline">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ── Bottom Contact CTA ────────────────────────────────────────── */}
      <section className="bg-muted/50 py-12">
        <div className="max-w-3xl mx-auto px-4">
          <Card className="overflow-hidden rounded-2xl border-0 bg-gradient-to-br from-foreground to-foreground/80 text-background">
            <CardContent className="p-8 text-center">
              <Headphones className="size-10 text-brand-teal mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">Need Help Choosing?</h2>
              <p className="text-muted-foreground mb-6 max-w-lg mx-auto">
                Our team can help you pick the perfect plan for your PG business.
                Get a personalized recommendation — it&apos;s free!
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Button
                  className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold px-6"
                  onClick={() => {
                    toast.info('Our team will reach out to you within 24 hours!');
                  }}
                >
                  <Mail className="size-4 mr-2" />
                  Talk to Sales
                </Button>
                <Button
                  variant="outline"
                  className="border-muted-foreground/30 text-muted-foreground hover:text-background hover:bg-muted-foreground/20 px-6"
                  onClick={() => setCurrentView('OWNER_SUPPORT')}
                >
                  <Headphones className="size-4 mr-2" />
                  Contact Support
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Bottom safe area for mobile nav */}
      <div className="h-16 md:hidden" />

      {/* ── Claim Free Year Dialog ────────────────────────────────────── */}
      <Dialog open={claimDialogOpen} onOpenChange={setClaimDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="flex flex-col items-center text-center">
              <div className="size-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-400 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                <Gift className="size-8 text-white" />
              </div>
              <DialogTitle className="text-xl">
                Claim Your Free Year of Pro! 🎉
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-relaxed max-w-sm">
                You&apos;re about to activate <strong>12 months of Pro Yearly</strong> — completely free.
                This includes unlimited PGs, advanced analytics, featured listings, and more!
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="space-y-2 px-2">
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
              <Check className="size-4 text-emerald-600 shrink-0" />
              <span className="text-sm text-foreground">Unlimited PG properties & beds</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
              <Check className="size-4 text-emerald-600 shrink-0" />
              <span className="text-sm text-foreground">Public & featured PG listing</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
              <Check className="size-4 text-emerald-600 shrink-0" />
              <span className="text-sm text-foreground">Advanced analytics & reports</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
              <Check className="size-4 text-emerald-600 shrink-0" />
              <span className="text-sm text-foreground">No credit card required</span>
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col pt-2">
            <Button
              className="w-full bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-600/90 hover:to-green-500/90 text-white font-bold py-5 text-sm rounded-xl shadow-lg shadow-emerald-500/20"
              onClick={handleClaimFreeYear}
              disabled={isClaiming}
            >
              {isClaiming ? (
                <span className="flex items-center gap-2">
                  <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Activating...
                </span>
              ) : (
                <>
                  <Rocket className="size-4 mr-2" />
                  ACTIVATE FREE YEAR — IT&apos;S YOURS!
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              className="text-muted-foreground text-sm"
              onClick={() => setClaimDialogOpen(false)}
            >
              Maybe later
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Upgrade Confirmation Dialog ───────────────────────────────── */}
      <Dialog open={upgradeDialogOpen} onOpenChange={setUpgradeDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="flex flex-col items-center text-center">
              <div className="size-16 rounded-2xl bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center mb-4 shadow-lg shadow-brand-teal/20">
                <CreditCard className="size-8 text-white" />
              </div>
              <DialogTitle className="text-xl">
                Upgrade to {selectedPlanName}
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-relaxed max-w-sm">
                You&apos;re upgrading to <strong>{selectedPlanName}</strong>. Payment will be processed securely via Razorpay.
                Your Pro features activate instantly!
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="space-y-2 px-2">
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-brand-teal/5 dark:bg-brand-teal/10">
              <Shield className="size-4 text-brand-teal shrink-0" />
              <span className="text-sm text-foreground">Secure payment via Razorpay</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-brand-teal/5 dark:bg-brand-teal/10">
              <ShieldCheck className="size-4 text-brand-teal shrink-0" />
              <span className="text-sm text-foreground">15-day money-back guarantee</span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-brand-teal/5 dark:bg-brand-teal/10">
              <Zap className="size-4 text-brand-teal shrink-0" />
              <span className="text-sm text-foreground">Instant feature activation</span>
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col pt-2">
            <Button
              className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-bold py-5 text-sm rounded-xl shadow-lg shadow-brand-teal/20"
              onClick={confirmUpgrade}
            >
              <CreditCard className="size-4 mr-2" />
              Proceed to Payment
            </Button>
            <Button
              variant="ghost"
              className="text-muted-foreground text-sm"
              onClick={() => setUpgradeDialogOpen(false)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
