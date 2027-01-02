'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  Search, MapPin, Users, Building2, Star, ChevronRight,
  Shield, Banknote, Smartphone, UsersRound, Lock, Headphones,
  ArrowRight, CheckCircle2, Sparkles, Wifi, Snowflake, PlayCircle,
  UtensilsCrossed, TrainFront, BedDouble, Quote,
  ChevronLeft, BadgeCheck, IndianRupee,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { CITIES } from '@/lib/constants';
import { ALL_POSTS } from '@/lib/blog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/lib/toast';
import type { PGGender } from '@/lib/types';

// ============================
// Animated Counter
// ============================
function AnimatedCounter({ target, suffix = '' }: { target: string; suffix?: string }) {
  const [display, setDisplay] = useState('0');
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });

  useEffect(() => {
    if (!isInView) return;
    const numStr = target.replace(/[^0-9]/g, '');
    const numTarget = parseInt(numStr, 10);
    if (!numStr || isNaN(numTarget)) return;
    const prefix = target.match(/^[^0-9]*/)?.[0] || '';
    const endSuffix = target.match(/[^0-9]*$/)?.[0] || '';
    let current = 0;
    const increment = Math.ceil(numTarget / 60);
    const timer = setInterval(() => {
      current += increment;
      if (current >= numTarget) {
        current = numTarget;
        clearInterval(timer);
      }
      setDisplay(`${prefix}${current.toLocaleString('en-IN')}${endSuffix}${suffix}`);
    }, 25);
    return () => clearInterval(timer);
  }, [target, suffix, isInView]);

  return <span ref={ref}>{display}</span>;
}

// ============================
// Scroll Animation Wrapper
// ============================
function FadeInSection({ children, className, delay = 0 }: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 30 }}
      transition={{ duration: 0.5, delay, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ============================
// Section Heading
// ============================
function SectionHeading({ badge, title, highlight, description }: {
  badge?: string;
  title: string;
  highlight?: string;
  description?: string;
}) {
  return (
    <FadeInSection className="text-center max-w-2xl mx-auto mb-10 md:mb-14">
      {badge && (
        <Badge className="mb-3 px-3 py-1 text-xs font-medium bg-primary/10 text-primary border-primary/20">
          {badge}
        </Badge>
      )}
      <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground mb-3">
        {title}{' '}
        {highlight && (
          <span className="text-primary">{highlight}</span>
        )}
      </h2>
      {description && (
        <p className="text-muted-foreground text-sm sm:text-base max-w-xl mx-auto">{description}</p>
      )}
    </FadeInSection>
  );
}

// ============================
// Hero Section
// ============================
export default function HeroSection() {
  const { searchFilters, setSearchFilters, setCurrentView } = useAppStore();
  const [localCity, setLocalCity] = useState(searchFilters.city || 'Bangalore');
  const [localGender, setLocalGender] = useState<string>(searchFilters.gender || 'ALL');
  const [localQuery, setLocalQuery] = useState(searchFilters.query || '');
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const [fbName, setFbName] = useState('');
  const [fbEmail, setFbEmail] = useState('');
  const [fbType, setFbType] = useState<'GENERAL' | 'FEATURE_REQUEST' | 'COMMUNITY' | 'PAYMENTS'>('GENERAL');
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [fbSent, setFbSent] = useState(false);

  const handleSearch = (overrideQuery?: string, overrideCity?: string) => {
    setSearchFilters({
      city: overrideCity ?? localCity,
      gender: localGender as PGGender | 'ALL',
      query: overrideQuery ?? localQuery,
    });
    setCurrentView('PG_LISTING');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  const handleCityClick = (city: string) => {
    setLocalCity(city);
    handleSearch(localQuery, city);
  };

  const submitPublicFeedback = async () => {
    if (!fbMessage.trim()) {
      toast.error('Please write your feedback or request');
      return;
    }
    setFbSending(true);
    try {
      const res = await fetch('/api/app-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: fbType,
          rating: fbRating,
          message: fbMessage.trim(),
          name: fbName.trim() || undefined,
          email: fbEmail.trim() || undefined,
          wantsUpdates: true,
        }),
      });
      if (!res.ok) throw new Error('Failed');
      setFbSent(true);
      setFbMessage('');
      toast.success('Thank you! Your message has been recorded for our team.');
    } catch {
      toast.error('Could not submit right now. Please try again.');
    } finally {
      setFbSending(false);
    }
  };

  return (
    <div className="relative">
      {/* ===================== */}
      {/* 1. HERO — Clean white */}
      {/* ===================== */}
      <section className="relative bg-background pt-8 pb-12 md:pt-14 md:pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex justify-center mb-5"
          >
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-primary/10 text-primary rounded-full text-xs font-semibold">
              <span className="size-1.5 rounded-full bg-primary" />
              Trusted by Tenants &bull; 2,400+ Real PGs Listed &bull; Owner Verification Underway
            </span>
          </motion.div>

          {/* Heading */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="text-center max-w-3xl mx-auto mb-8"
          >
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4 leading-snug">
              Your Next PG Home is{' '}
              <span className="text-primary">One Search Away</span>
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto leading-relaxed">
              2,400+ real PGs across Bangalore, live now. Zero brokerage, real photos, direct owner contact.
              We're onboarding owners to verify listings — verified PGs are coming soon.
            </p>
          </motion.div>

          {/* Search Bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="max-w-2xl mx-auto mb-5"
          >
            <div className="bg-card rounded-xl border border-gold/30 shadow-gold-sm p-1.5 focus-within:ring-1 ring-gold">
              <div className="flex flex-col sm:flex-row gap-1.5 sm:flex-wrap">
                {/* City */}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 min-w-0 sm:min-w-[140px]">
                  <MapPin className="size-4 text-primary shrink-0" />
                  <Select value={localCity} onValueChange={setLocalCity}>
                    <SelectTrigger className="border-0 bg-transparent shadow-none p-0 h-auto focus:ring-0 w-full text-sm">
                      <SelectValue placeholder="City" />
                    </SelectTrigger>
                    <SelectContent>
                      {CITIES.map((city) => (
                        <SelectItem key={city} value={city}>{city}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Search */}
                <div className="flex-1 flex items-center gap-2 px-3 py-2 min-w-[140px]">
                  <Search className="size-4 text-muted-foreground shrink-0" />
                  <Input
                    placeholder="Search by area, PG name..."
                    value={localQuery}
                    onChange={(e) => setLocalQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="border-0 shadow-none focus-visible:ring-0 p-0 h-auto text-sm"
                  />
                </div>

                {/* Gender */}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 min-w-0 sm:min-w-[120px]">
                  <Users className="size-4 text-muted-foreground shrink-0" />
                  <Select value={localGender} onValueChange={setLocalGender}>
                    <SelectTrigger className="border-0 bg-transparent shadow-none p-0 h-auto focus:ring-0 w-full text-sm">
                      <SelectValue placeholder="Gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All</SelectItem>
                      <SelectItem value="MALE">Male</SelectItem>
                      <SelectItem value="FEMALE">Female</SelectItem>
                      <SelectItem value="UNISEX">Unisex</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Button */}
                <Button
                  onClick={() => handleSearch()}
                  className="bg-primary hover:bg-primary/90 text-white rounded-lg px-6 h-10 text-sm font-medium"
                >
                  <Search className="size-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Search</span>
                </Button>
              </div>
            </div>

            {/* Secondary CTA — animated tenant guide */}
            <div className="flex justify-center mt-3">
              <button
                onClick={() => setCurrentView('TENANT_GUIDE')}
                className="group inline-flex items-center gap-2 rounded-full border border-gold/40 bg-card px-4 py-2 text-sm font-medium text-foreground shadow-gold-sm hover:border-primary/40 hover:bg-primary/5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                aria-label="Open the animated tenant guide: see how StayEg works"
              >
                <PlayCircle className="size-4.5 text-primary group-hover:scale-110 transition-transform" aria-hidden="true" />
                See how StayEg works
                <span className="hidden sm:inline text-xs font-normal text-muted-foreground">&mdash; 60-sec animated walkthrough</span>
              </button>
            </div>

            {/* Quick tags */}
            <div className="flex flex-wrap justify-center gap-1.5 mt-3">
              {[
                { label: 'WiFi', icon: Wifi },
                { label: 'AC', icon: Snowflake },
                { label: 'Meals', icon: UtensilsCrossed },
                { label: 'Near Metro', icon: TrainFront },
                { label: 'Single', icon: BedDouble },
              ].map((tag) => (
                <button
                  key={tag.label}
                  onClick={() => { setLocalQuery(tag.label); handleSearch(tag.label, localCity); }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-muted-foreground bg-muted/50 rounded-full hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                >
                  <tag.icon className="size-3" />
                  {tag.label}
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Divider */}
      <div className="h-px bg-border" />

      {/* ===================== */}
      {/* 2. HOW IT WORKS       */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <SectionHeading
            badge="Simple & Quick"
            title="How StayEg"
            highlight="Works"
            description="From search to move-in in under 5 minutes. No broker, no hassle, no guesswork."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 max-w-4xl mx-auto">
            {[
              { step: '01', icon: Search, title: 'Search & Discover', desc: 'Filter by area, budget, amenities, and gender preference. Every listing shows real photos, location, and contact details.' },
              { step: '02', icon: CheckCircle2, title: 'Book Instantly', desc: 'Select your bed, confirm details, and pay securely. Get instant booking confirmation — no broker involved.' },
              { step: '03', icon: Building2, title: 'Move In Stress-Free', desc: 'Complete digital KYC, track your booking, and move in with confidence. Raise complaints in-app anytime.' },
            ].map((item, idx) => (
              <FadeInSection key={item.step} delay={idx * 0.1}>
                <Card className="border border-gold/20 shadow-gold-sm hover:shadow-gold transition-shadow group bg-card">
                  <CardContent className="p-5 md:p-6">
                    <div className="size-11 rounded-xl bg-primary flex items-center justify-center mb-4">
                      <item.icon className="size-5 text-white" />
                    </div>
                    <div className="text-xs font-bold text-muted-foreground mb-1">STEP {item.step}</div>
                    <h3 className="text-base font-bold text-foreground mb-1.5">{item.title}</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
                  </CardContent>
                </Card>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== */}
      {/* 3. WHY CHOOSE STAYEG  */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-section-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <SectionHeading
            badge="Why StayEg"
            title="The StayEg"
            highlight="Advantage"
            description="India's only full-stack PG platform — for tenants, owners, and service vendors."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: Shield, title: 'Honest, Clearly-Labelled Listings', desc: 'Directory listings are clearly marked and show indicative info. The Verified badge appears only after our team confirms the owner.', color: 'bg-brand-lime/15 text-brand-lime' },
              { icon: Banknote, title: 'Zero Brokerage, Ever', desc: 'No middlemen, no booking fees, no convenience charges. The price you see is the price you pay.', color: 'bg-primary/10 text-primary' },
              { icon: Smartphone, title: 'Complete PG Management', desc: 'PG Owners: Automate rent collection, track occupancy, manage staff, and monitor complaints — all from your phone.', color: 'bg-brand-teal/10 text-brand-teal' },
              { icon: UsersRound, title: 'Built-In Community', desc: 'Connect with fellow tenants, find roommates, join local events, and never feel alone in a new city.', color: 'bg-chart-3/10 text-chart-3' },
              { icon: Lock, title: 'Privacy & Data Protection', desc: 'Your details are stored securely with strict access controls and used only to coordinate your stay or claim.', color: 'bg-brand-sage/10 text-brand-sage' },
              { icon: Headphones, title: 'Direct Support & Feedback', desc: 'Every inquiry, claim, and suggestion goes straight to our team — emergency numbers 100 / 108 / 1091 available in-app.', color: 'bg-destructive/10 text-destructive' },
            ].map((item, idx) => (
              <FadeInSection key={item.title} delay={idx * 0.05}>
                <Card className="border border-gold/20 shadow-gold-sm hover:shadow-gold hover:-translate-y-0.5 transition-all bg-card">
                  <CardContent className="p-5">
                    <div className={`size-10 rounded-lg ${item.color} flex items-center justify-center mb-3`}>
                      <item.icon className="size-5" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground mb-1">{item.title}</h3>
                    <p className="text-muted-foreground text-xs leading-relaxed">{item.desc}</p>
                  </CardContent>
                </Card>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ===================== */}
      {/* 4. FOR PG OWNERS      */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <FadeInSection>
            <div className="rounded-2xl bg-section-dark p-8 md:p-12">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
                <div>
                  <Badge className="mb-4 bg-primary/20 text-primary border-primary/30">
                    <Sparkles className="size-3" />
                    For PG Owners
                  </Badge>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3 leading-snug">
                    The Future of PG Management is{' '}
                    <span className="text-primary">Here</span>
                  </h2>
                  <p className="text-gray-300 mb-6 text-sm">
                    Run your PG business like a pro — automate rent, manage staff, track occupancy, and delight tenants. All from one dashboard.
                  </p>

                  <ul className="space-y-3 mb-8">
                    {[
                      'Accept bookings & manage beds from your phone',
                      'Automated rent reminders with UPI & card collection',
                      'Staff shift scheduling & attendance tracking',
                      'Real-time occupancy analytics & revenue dashboards',
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <CheckCircle2 className="size-4 text-primary shrink-0" />
                        <span className="text-gray-300 text-sm">{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="inline-flex items-center gap-2 bg-white/10 border border-white/15 rounded-lg px-3 py-1.5 mb-5">
                    <Sparkles className="size-4 text-amber-400" />
                    <span className="text-white text-xs font-semibold">First 1,000 PG Owners Get 1 Year FREE*</span>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => setCurrentView('CLAIM_OFFER')}
                      className="bg-primary hover:bg-primary/90 text-white rounded-lg px-6 h-10 text-sm font-medium"
                    >
                      Claim 1 Year FREE
                      <ArrowRight className="size-4 ml-1.5" />
                    </Button>
                    <Button
                      onClick={() => setCurrentView('OWNER_CLAIM')}
                      variant="outline"
                      className="border-white/30 text-white hover:bg-white/10 rounded-lg px-5 h-10 text-sm font-medium bg-transparent"
                    >
                      Claim Existing Listing
                    </Button>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-2.5">*Terms &amp; Conditions apply. Subject to manual ownership verification by the StayEg team.</p>
                </div>

                {/* Feature cards */}
                <div className="hidden lg:grid grid-cols-2 gap-3">
                  {[
                    { icon: Smartphone, label: 'Mobile-First', value: 'Manage from anywhere' },
                    { icon: Banknote, label: 'Rent Collection', value: 'UPI, cards & auto reminders' },
                    { icon: Users, label: 'Staff Management', value: 'Shifts, attendance & tasks' },
                    { icon: Star, label: 'Smart Analytics', value: 'Revenue & occupancy insights' },
                  ].map((item) => (
                    <div key={item.label} className="bg-white/5 border border-white/10 rounded-xl p-4">
                      <item.icon className="size-6 text-primary mb-2" />
                      <h4 className="text-white font-semibold text-sm mb-0.5">{item.label}</h4>
                      <p className="text-gray-300 text-xs">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 5. FOR VENDORS        */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-section-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <FadeInSection>
            <div className="rounded-2xl overflow-hidden border border-border bg-card shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-0">
                <div className="bg-gradient-to-br from-brand-deep to-brand-teal p-8 md:p-10 flex flex-col justify-center min-h-[240px]">
                  <Badge className="mb-4 bg-white/15 backdrop-blur-sm text-white border-white/25 self-start">
                    For Service Providers
                  </Badge>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2 leading-snug">
                    Grow Your Service Business with StayEg
                  </h2>
                  <p className="text-white text-sm">
                    List plumbing, electrical, cleaning, laundry, and repair services for PG owners and tenants in your city.
                  </p>
                </div>

                <div className="p-8 md:p-10">
                  <ul className="space-y-4 mb-6">
                    {[
                      { icon: UsersRound, title: 'Direct Tenant Enquiries', desc: 'Receive genuine service requests from tenants and PG owners in your area — no cold calling.' },
                      { icon: Building2, title: 'Smart Scheduling', desc: 'Set your availability, accept jobs on your terms, and manage your calendar from the app.' },
                      { icon: Star, title: 'Build Your Reputation', desc: 'Every completed job earns you ratings and reviews. Higher ratings mean more visibility and bookings.' },
                    ].map((item) => (
                      <li key={item.title} className="flex items-start gap-3">
                        <div className="size-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <item.icon className="size-4 text-primary" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground text-sm mb-0.5">{item.title}</h4>
                          <p className="text-muted-foreground text-xs">{item.desc}</p>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <Button
                    onClick={() => setCurrentView('SIGNUP')}
                    variant="outline"
                    className="border-primary/30 text-primary hover:bg-primary/5 rounded-lg px-5 h-9 text-sm shadow-gold"
                  >
                    Register as Vendor
                    <ArrowRight className="size-3.5 ml-1.5" />
                  </Button>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 6. STATS              */}
      {/* ===================== */}
      <section className="py-12 md:py-14 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <FadeInSection>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
              {[
                { icon: Building2, value: '2,400+', label: 'Real PGs Listed', color: 'bg-primary/10 text-primary' },
                { icon: BadgeCheck, value: '100%', label: 'Free for Tenants', color: 'bg-brand-lime/15 text-brand-lime' },
                { icon: MapPin, value: '24+', label: 'Bangalore Areas', color: 'bg-brand-teal/10 text-brand-teal' },
                { icon: IndianRupee, value: '₹0', label: 'Brokerage Charges', color: 'bg-brand-sage/10 text-brand-sage' },
              ].map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: index * 0.08 }}
                  className="bg-muted/50 rounded-xl p-4 md:p-5 text-center border border-border"
                >
                  <div className={`size-10 rounded-xl ${stat.color} flex items-center justify-center mx-auto mb-2`}>
                    <stat.icon className="size-5" />
                  </div>
                  <div className="text-xl sm:text-2xl font-bold text-foreground mb-0.5">
                    <AnimatedCounter target={stat.value} />
                  </div>
                  <div className="text-xs text-muted-foreground">{stat.label}</div>
                </motion.div>
              ))}
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 7. TRUST BADGES       */}
      {/* ===================== */}
      <section className="py-8 bg-section-muted border-y border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <FadeInSection>
            <div className="flex flex-wrap justify-center gap-6 md:gap-12">
              {[
                { icon: Shield, label: 'Real Directory Listings', desc: 'Clearly labelled, honestly priced', color: 'bg-brand-lime/15 text-brand-lime' },
                { icon: BadgeCheck, label: 'Owner Verification', desc: 'Rolling out now', color: 'bg-primary/10 text-primary' },
                { icon: Banknote, label: 'Zero Brokerage', desc: 'No hidden charges', color: 'bg-primary/10 text-primary' },
                { icon: Lock, label: '₹0 Free Booking', desc: 'Direct-to-PG rent receipts', color: 'bg-brand-teal/10 text-brand-teal' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2.5">
                  <div className={`size-10 rounded-lg ${item.color} flex items-center justify-center`}>
                    <item.icon className="size-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs">{item.label}</div>
                    <div className="text-[11px] text-muted-foreground">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 8. THE STAYEG PROMISE */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <SectionHeading
            badge="Our Promise"
            title="Why Tenants"
            highlight="Trust StayEg"
            description="We are building India's most transparent PG platform — here is what you can count on from day one."
          />

          <FadeInSection>
            <div className="relative">
              <div className="hidden md:grid md:grid-cols-3 gap-4">
                {promiseCards.map((t, idx) => (
                  <PromiseCard key={idx} card={t} />
                ))}
              </div>

              <div className="md:hidden">
                <div className="overflow-hidden">
                  <motion.div
                    className="flex"
                    animate={{ x: `-${testimonialIdx * 100}%` }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  >
                    {promiseCards.map((t, idx) => (
                      <div key={idx} className="w-full shrink-0 px-1">
                        <PromiseCard card={t} />
                      </div>
                    ))}
                  </motion.div>
                </div>

                <div className="flex items-center justify-center gap-2 mt-3">
                  <button onClick={() => setTestimonialIdx((prev) => Math.max(0, prev - 1))} disabled={testimonialIdx === 0}
                    aria-label="Previous"
                    className="size-11 rounded-full bg-muted text-muted-foreground flex items-center justify-center disabled:opacity-40 hover:bg-primary/10 hover:text-primary transition-colors">
                    <ChevronLeft className="size-5" />
                  </button>
                  <div className="flex items-center" role="tablist" aria-label="Testimonial slides">
                    {promiseCards.map((_, idx) => (
                      <button key={idx} onClick={() => setTestimonialIdx(idx)} role="tab"
                        aria-selected={idx === testimonialIdx}
                        aria-label={`Go to slide ${idx + 1} of ${promiseCards.length}`}
                        className="flex items-center justify-center min-w-[40px] min-h-[40px] cursor-pointer">
                        <span className={`rounded-full transition-all ${idx === testimonialIdx ? 'w-6 h-1.5 bg-primary' : 'w-1.5 h-1.5 bg-border hover:bg-muted-foreground/50'}`} />
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setTestimonialIdx((prev) => Math.min(promiseCards.length - 1, prev + 1))} disabled={testimonialIdx === promiseCards.length - 1}
                    aria-label="Next"
                    className="size-11 rounded-full bg-muted text-muted-foreground flex items-center justify-center disabled:opacity-40 hover:bg-primary/10 hover:text-primary transition-colors">
                    <ChevronRight className="size-5" />
                  </button>
                </div>
              </div>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 8.5 BLOG             */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-end justify-between mb-8">
            <div>
              <div className="inline-flex items-center gap-1.5 bg-primary/10 text-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
                <Sparkles className="size-3.5" />
                StayEg Blog
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">
                Learn Before You <span className="text-primary">Move In</span>
              </h2>
              <p className="text-muted-foreground text-sm mt-2 max-w-lg">
                Deep, honest guides on PG living, rent cycles, verification and growth — written for tenants and owners.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setCurrentView('BLOG_LIST')}
              className="hidden sm:inline-flex rounded-lg border-primary/30 text-primary hover:bg-primary/10"
            >
              View all articles <ArrowRight className="size-4 ml-1.5" />
            </Button>
          </div>
          <FadeInSection>
            <div className="grid sm:grid-cols-3 gap-4">
              {ALL_POSTS.slice(0, 3).map((post) => (
                <button
                  key={post.slug}
                  onClick={() => { useAppStore.getState().setSelectedBlogSlug(post.slug); setCurrentView('BLOG_POST'); }}
                  className="group text-left rounded-xl border border-border bg-card overflow-hidden hover:border-primary/40 hover:shadow-lg hover:shadow-primary/[0.06] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  aria-label={`Read: ${post.title}`}
                >
                  <div className="h-2 bg-gradient-to-r from-primary via-primary/70 to-primary/40" />
                  <div className="p-4">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">{post.category}</span>
                    <h3 className="text-sm font-semibold leading-snug mt-2.5 group-hover:text-primary transition-colors line-clamp-2">{post.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{post.excerpt}</p>
                    <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
                      <span>{post.readMinutes} min read</span>
                      <ArrowRight className="size-3 ml-auto group-hover:translate-x-1 transition-transform" />
                    </p>
                  </div>
                </button>
              ))}
            </div>
            <div className="sm:hidden mt-4 text-center">
              <Button variant="outline" onClick={() => setCurrentView('BLOG_LIST')} className="rounded-lg border-primary/30 text-primary hover:bg-primary/10">
                View all articles <ArrowRight className="size-4 ml-1.5" />
              </Button>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 9. CTA               */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-primary">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <FadeInSection>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
              Stop Searching. Start Living.
            </h2>
            <p className="text-white text-sm mb-6 max-w-lg mx-auto">
              2,400+ real PGs are live on StayEg today. Zero brokerage, honest info, and direct owner contact. Why wait?
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-4">
              <Button onClick={() => setCurrentView('PG_LISTING')}
                className="bg-background text-primary hover:bg-muted rounded-lg px-6 h-10 text-sm font-semibold">
                <Search className="size-4 mr-1.5" />
                Find PG Now
              </Button>
              <Button onClick={() => setCurrentView('OWNER_CLAIM')}
                variant="outline"
                className="border-2 border-white/70 text-white hover:bg-white/15 rounded-lg px-6 h-10 text-sm font-semibold bg-transparent">
                <Building2 className="size-4 mr-1.5" />
                Take Control of Your PG
              </Button>
            </div>

            <div className="inline-flex items-center gap-1.5 text-white text-xs">
              <CheckCircle2 className="size-3.5" />
              100% Free for Tenants &bull; First 1,000 PG Owners Get 1 Year Free* (*T&amp;C Apply)
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 9.5 FEEDBACK & REQUESTS */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-background">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <SectionHeading
            badge="We're Listening"
            title="Share Feedback or"
            highlight="Ask Us Anything"
            description="Reviews, feature ideas, PG listing requests, or anything you want to tell our team — every submission is recorded and read directly by our founders."
          />
          <FadeInSection>
            <Card className="border border-gold/25 shadow-gold-sm">
              <CardContent className="p-5 sm:p-6 space-y-4">
                {fbSent ? (
                  <div className="text-center py-6 space-y-2">
                    <CheckCircle2 className="size-10 text-emerald-500 mx-auto" />
                    <h3 className="text-base font-bold text-foreground">Thank you! Recorded in StayEg OS.</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                      Our team reads every message and review as we verify PGs and roll out new features.
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setFbSent(false)} className="mt-2">
                      Send another message
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {([
                        ['GENERAL', 'Review / Feedback'],
                        ['FEATURE_REQUEST', 'Suggest Feature'],
                        ['COMMUNITY', 'City / Community Request'],
                        ['PAYMENTS', 'List / Partner Query'],
                      ] as const).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFbType(val)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                            fbType === val
                              ? 'border-primary bg-primary text-white'
                              : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/40'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Rate StayEg">
                      <span className="text-xs text-muted-foreground mr-1">Experience:</span>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setFbRating(s)}
                          aria-label={`${s} star`}
                          className="p-1"
                        >
                          <Star className={`size-5 ${s <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} />
                        </button>
                      ))}
                    </div>
                    <Textarea
                      value={fbMessage}
                      onChange={(e) => setFbMessage(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Tell us about your PG search, suggest a feature, request your city/PG to be added, or share an honest review..."
                      className="rounded-xl text-sm"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        value={fbName}
                        onChange={(e) => setFbName(e.target.value)}
                        placeholder="Your name (optional)"
                        className="h-10 rounded-xl text-sm"
                      />
                      <Input
                        type="email"
                        value={fbEmail}
                        onChange={(e) => setFbEmail(e.target.value)}
                        placeholder="Email or contact (optional)"
                        className="h-10 rounded-xl text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <button type="button" onClick={() => setCurrentView('OWNER_CLAIM')} className="text-primary font-semibold hover:underline">
                          Claim your PG →
                        </button>
                        <button type="button" onClick={() => setCurrentView('CLAIM_OFFER')} className="text-primary font-semibold hover:underline">
                          1-Yr Free Offer (*T&amp;C) →
                        </button>
                      </div>
                      <Button onClick={submitPublicFeedback} disabled={fbSending} className="bg-primary hover:bg-primary/90 text-white rounded-xl px-6">
                        {fbSending ? 'Sending...' : 'Submit'}
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </FadeInSection>
        </div>
      </section>

      {/* ===================== */}
      {/* 10. CITIES            */}
      {/* ===================== */}
      <section className="py-12 md:py-16 bg-section-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <SectionHeading
            badge="Our Presence"
            title="Find a PG in"
            highlight="Your City"
            description="StayEg is live in Bangalore with 2,400+ real PGs — more cities launching soon. Tap your city to start exploring."
          />

          <FadeInSection>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-w-3xl mx-auto">
              {CITIES.map((city, idx) => (
                <motion.button
                  key={city}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.2, delay: idx * 0.03 }}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleCityClick(city)}
                  className="group bg-card rounded-xl border border-border p-3 text-center hover:border-primary/30 hover:shadow-sm transition-all cursor-pointer"
                >
                  <MapPin className="size-4 text-primary mx-auto mb-1.5" />
                  <div className="font-medium text-foreground text-xs">{city}</div>
                </motion.button>
              ))}
            </div>
          </FadeInSection>
        </div>
      </section>
    </div>
  );
}

// ============================
// The StayEg Promise (honest launch-phase messaging)
// ============================
const promiseCards = [
  {
    icon: Building2,
    title: '2,400+ Real PGs, Live Now',
    tag: 'Bangalore directory',
    quote: 'Every listing is a real PG with real photos, location and contact details — browsable today. Free for tenants, zero brokerage, always.',
  },
  {
    icon: BadgeCheck,
    title: 'Owner Verification Underway',
    tag: 'Launch phase',
    quote: 'PG owners are claiming their listings and getting verified right now. Owner-confirmed rent, photos and availability start appearing soon.',
  },
  {
    icon: Shield,
    title: 'Honest Info, Always',
    tag: 'Our commitment',
    quote: 'Where details are indicative we say so clearly. No fake badges, no inflated claims, no hidden charges — and your data stays protected.',
  },
];

function PromiseCard({ card: { icon: Icon, title, tag, quote } }: {
  card: (typeof promiseCards)[0];
}) {
  return (
    <Card className="border border-gold/20 shadow-gold-sm bg-card">
      <CardContent className="p-5">
        <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3">
          <Icon className="size-5 text-primary" />
        </div>
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-sm font-bold text-foreground">{title}</h3>
        </div>
        <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground mb-2">{tag}</span>
        <p className="text-muted-foreground text-sm leading-relaxed">{quote}</p>
      </CardContent>
    </Card>
  );
}
