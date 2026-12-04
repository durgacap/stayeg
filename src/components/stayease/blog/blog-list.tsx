'use client';

/**
 * StayEg Blog — listing view
 * ==========================
 * Magazine-style landing for the StayEg blog: featured hero, category filter,
 * search, and an animated grid of generated (SVG-style) thumbnails. Purely
 * presentational over src/lib/blog — every card links into the reader view.
 */

import { useMemo, useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Search, BookOpen, Clock, Calendar,
  Star, Sparkles, MapPin, ClipboardCheck, Scale, PackageCheck, Landmark,
  GraduationCap, Briefcase, ShieldCheck, Users, Building2, Wallet, QrCode,
  TrendingUp, Rocket, LineChart, Shield, Receipt, Compass, BadgePercent, Bot,
  BookMarked,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/store/use-app-store';
import { ALL_POSTS, getBlogCategories } from '@/lib/blog';
import type { BlogPostData, BlogAccent } from '@/lib/blog/types';

/* ── icon registry (author-side picks) ── */
const BLOG_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'map-pin': MapPin, 'clipboard-check': ClipboardCheck, scale: Scale,
  'package-check': PackageCheck, landmark: Landmark, 'graduation-cap': GraduationCap,
  briefcase: Briefcase, 'shield-check': ShieldCheck, users: Users,
  'building-2': Building2, wallet: Wallet, 'qr-code': QrCode, sparkles: Sparkles,
  'trending-up': TrendingUp, rocket: Rocket, 'line-chart': LineChart, shield: Shield,
  receipt: Receipt, star: Star, compass: Compass, 'badge-percent': BadgePercent,
  bot: Bot, 'book-open': BookOpen, 'book-marked': BookMarked,
};

const ACCENT: Record<BlogAccent, { grad: string; chip: string; text: string; ring: string }> = {
  teal:    { grad: 'from-teal-500 via-emerald-500 to-teal-700',   chip: 'bg-teal-500/15 text-teal-600 dark:text-teal-300',    text: 'text-teal-600 dark:text-teal-300',    ring: 'ring-teal-500/30' },
  amber:   { grad: 'from-amber-400 via-orange-500 to-amber-600',  chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-300', text: 'text-amber-600 dark:text-amber-300',  ring: 'ring-amber-500/30' },
  rose:    { grad: 'from-rose-500 via-pink-500 to-rose-700',      chip: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',    text: 'text-rose-600 dark:text-rose-300',    ring: 'ring-rose-500/30' },
  violet:  { grad: 'from-violet-500 via-purple-500 to-violet-700', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', text: 'text-violet-600 dark:text-violet-300', ring: 'ring-violet-500/30' },
  emerald: { grad: 'from-emerald-500 via-green-500 to-emerald-700', chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300', text: 'text-emerald-600 dark:text-emerald-300', ring: 'ring-emerald-500/30' },
  orange:  { grad: 'from-orange-500 via-amber-500 to-orange-600',  chip: 'bg-orange-500/15 text-orange-600 dark:text-orange-300', text: 'text-orange-600 dark:text-orange-300', ring: 'ring-orange-500/30' },
  cyan:    { grad: 'from-cyan-500 via-sky-500 to-cyan-700',       chip: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',    text: 'text-cyan-600 dark:text-cyan-300',    ring: 'ring-cyan-500/30' },
  lime:    { grad: 'from-lime-500 via-green-500 to-lime-700',     chip: 'bg-lime-500/15 text-lime-600 dark:text-lime-300',    text: 'text-lime-600 dark:text-lime-300',    ring: 'ring-lime-500/30' },
};

/* punchy kicker per category — typographic hook, no images */
const KICKER: Record<string, string> = {
  Guides: '2026 Guide',
  'PG Owners': 'Owner Playbook',
  Tenants: 'Tenant Handbook',
  Industry: 'Industry Watch',
  StayEg: 'Product Notes',
  'Policy & Safety': 'Safety Brief',
};

/* ── generated hooking thumbnail: gradient + typography, no fake photos ── */
function BlogThumb({ post, className = '', big = false }: { post: BlogPostData; className?: string; big?: boolean }) {
  const a = ACCENT[post.accent];
  const Icon = BLOG_ICONS[post.icon] || BookOpen;
  const kicker = (KICKER[post.category] || post.category).toUpperCase();
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${a.grad} ${className}`}>
      {/* subtle pattern rings + waves */}
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="176" cy="14" r="48" fill="none" stroke="white" strokeWidth="1.4" />
        <circle cx="176" cy="14" r="31" fill="none" stroke="white" strokeWidth="1.1" />
        <circle cx="16" cy="112" r="44" fill="none" stroke="white" strokeWidth="1.4" />
        <circle cx="16" cy="112" r="27" fill="none" stroke="white" strokeWidth="1" />
        <path d="M0 30 Q50 12 100 30 T200 30" fill="none" stroke="white" strokeWidth="1" opacity="0.6" />
        <path d="M0 84 Q50 60 100 84 T200 84" fill="none" stroke="white" strokeWidth="1.2" />
        <path d="M0 94 Q50 70 100 94 T200 94" fill="none" stroke="white" strokeWidth="0.9" opacity="0.7" />
      </svg>
      {/* legibility wash — keeps the headline punchy over the gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/[0.04]" aria-hidden="true" />

      {/* glass icon tile */}
      <span
        className={`absolute top-3 left-3 inline-flex items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/30 backdrop-blur-sm ${big ? 'size-11' : 'size-9'}`}
        aria-hidden="true"
      >
        <Icon className={`text-white ${big ? 'size-5.5' : 'size-4.5'}`} />
      </span>

      {/* hook copy: kicker + category chip + big extrabold headline */}
      <div className={`relative h-full flex flex-col justify-end text-white ${big ? 'p-5 sm:p-6' : 'p-3.5'}`}>
        <div className={`flex flex-wrap items-center gap-2 ${big ? 'mb-2' : 'mb-1.5'}`}>
          <span
            className={`font-bold uppercase tracking-[0.18em] text-white/85 drop-shadow-sm ${big ? 'text-[11px]' : 'text-[10px]'}`}
          >
            {kicker}
          </span>
          <span
            className={`font-semibold bg-white/20 ring-1 ring-white/25 backdrop-blur-sm px-2 rounded-full ${big ? 'text-[11px] py-1' : 'text-[9.5px] py-0.5'}`}
          >
            {post.category}
          </span>
        </div>
        <h3
          className={`font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.45)] ${
            big ? 'text-xl sm:text-2xl line-clamp-3' : 'text-[15px] sm:text-base line-clamp-2'
          }`}
        >
          {post.title}
        </h3>
      </div>
    </div>
  );
}

function FadeIn({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-30px' });
  return (
    <motion.div ref={ref} initial={{ opacity: 0, y: 22 }} animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }} transition={{ duration: 0.45, delay, ease: 'easeOut' }} className={className}>
      {children}
    </motion.div>
  );
}

function fmtDate(iso: string) {
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch { return iso; }
}

export default function BlogListPage() {
  const { setCurrentView, setSelectedBlogSlug, goBack } = useAppStore();
  const [category, setCategory] = useState<string>('All');
  const [query, setQuery] = useState('');
  const categories = useMemo(() => ['All', ...getBlogCategories()], []);

  /* SEO: document title + description while the blog index is open */
  useEffect(() => {
    document.title = 'StayEg Blog — PG Living Guides, Owner Playbooks & Industry Insights';
    const setMeta = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    setMeta('description', 'Practical PG living guides, owner playbooks, safety explainers and StayEg product notes — written for tenants and PG owners in India.');
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_POSTS.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const featured = useMemo(() => ALL_POSTS.find((p) => p.featured) || ALL_POSTS[0], []);

  const openPost = (slug: string) => {
    setSelectedBlogSlug(slug);
    setCurrentView('BLOG_POST');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-teal/[0.04] via-background to-background">
      {/* ── header ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-2">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={() => goBack()} aria-label="Go back" className="rounded-xl">
            <ArrowLeft className="size-5" />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
              <BookMarked className="size-6 text-brand-teal" aria-hidden="true" />
              StayEg <span className="text-brand-teal">Blog</span>
            </h1>
            <p className="text-sm text-muted-foreground">Guides, playbooks and honest insights for PG tenants and owners</p>
          </div>
        </div>
      </div>

      {/* ── featured hero ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <FadeIn>
          <button
            onClick={() => openPost(featured.slug)}
            className="group w-full text-left rounded-3xl overflow-hidden border border-border/60 bg-card shadow-xl shadow-brand-teal/[0.06] hover:shadow-2xl hover:shadow-brand-teal/[0.12] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
            aria-label={`Read featured article: ${featured.title}`}
          >
            <div className="grid md:grid-cols-2">
              <div className="min-h-[190px] md:min-h-[280px]">
                <BlogThumb post={featured} className="w-full h-full min-h-[190px] md:min-h-[280px]" big />
              </div>
              <div className="p-5 sm:p-7 flex flex-col justify-center">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Badge className={`gap-1 border-0 ${ACCENT[featured.accent].chip}`}>
                    <Sparkles className="size-3" aria-hidden="true" /> Featured
                  </Badge>
                  <Badge variant="outline" className="text-muted-foreground">{featured.category}</Badge>
                  <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="size-3" aria-hidden="true" />{featured.readMinutes} min read</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold leading-snug tracking-tight group-hover:text-brand-teal transition-colors">{featured.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground line-clamp-3">{featured.excerpt}</p>
                <div className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-brand-teal">
                  Read the guide <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                </div>
              </div>
            </div>
          </button>
        </FadeIn>
      </div>

      {/* ── search + categories ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-8">
        <FadeIn delay={0.05}>
          <div className="relative max-w-md mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search articles…"
              className="pl-9 h-11 rounded-xl bg-card"
              aria-label="Search blog articles"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 [scrollbar-width:thin]" role="tablist" aria-label="Filter by category">
            {categories.map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-medium border transition-all ${
                  category === c
                    ? 'bg-brand-teal text-white border-brand-teal shadow-sm'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground hover:border-brand-teal/40'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </FadeIn>
      </div>

      {/* ── grid ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 pb-16">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <BookOpen className="size-10 mx-auto mb-3 opacity-40" aria-hidden="true" />
            No articles match your search. Try a different keyword.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            <AnimatePresence mode="popLayout">
              {filtered.map((post, i) => (
                <motion.div
                  key={post.slug}
                  layout
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
                >
                  <FadeIn delay={Math.min(i * 0.03, 0.25)} className="h-full">
                    <button
                      onClick={() => openPost(post.slug)}
                      className="group w-full h-full text-left rounded-2xl overflow-hidden border border-border/60 bg-card hover:border-brand-teal/40 hover:shadow-lg hover:shadow-brand-teal/[0.08] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                      aria-label={`Read article: ${post.title}`}
                    >
                      <div className="relative h-36">
                        <BlogThumb post={post} className="w-full h-full" />
                        {post.featured && (
                          <span className="absolute top-3 right-3 text-[11px] font-semibold bg-amber-400/95 text-amber-950 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Star className="size-3" aria-hidden="true" /> Featured
                          </span>
                        )}
                      </div>
                      <div className="p-4">
                        <h3 className="font-semibold leading-snug group-hover:text-brand-teal transition-colors line-clamp-2">{post.title}</h3>
                        <p className="mt-1.5 text-sm text-muted-foreground line-clamp-2">{post.excerpt}</p>
                        <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><Calendar className="size-3" aria-hidden="true" />{fmtDate(post.updatedAt)}</span>
                          <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden="true" />{post.readMinutes} min</span>
                          <span className="ml-auto font-semibold text-brand-teal flex items-center gap-0.5">
                            Read <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </FadeIn>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* ── about strip ── */}
        <FadeIn className="mt-12">
          <div className="rounded-2xl border border-border/60 bg-gradient-to-r from-brand-deep/[0.04] to-brand-teal/[0.07] p-6 text-center">
            <h2 className="text-lg font-bold">Written by the StayEg team</h2>
            <p className="mt-1.5 text-sm text-muted-foreground max-w-2xl mx-auto">
              Every guide is grounded in what tenants and PG owners deal with every day — deposits, food, commutes, rent cycles, verification and growth. No fluff, no fake numbers.
            </p>
          </div>
        </FadeIn>
      </div>
    </div>
  );
}
