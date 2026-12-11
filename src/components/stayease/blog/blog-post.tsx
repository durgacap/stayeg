'use client';

/**
 * StayEg Blog — article reader view
 * =================================
 * Renders a BlogPostData into a long-form, SEO/AEO-optimized article:
 * sticky TOC, animated infographics, callouts, steps, checklists, tables,
 * FAQ accordion (with FAQPage JSON-LD), Article JSON-LD, related posts and
 * authoritative outbound references.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Clock, Calendar, Tag, ChevronDown, ListTree,
  ExternalLink, BookOpen, Lightbulb, Info, AlertTriangle, CheckCircle2,
  HelpCircle, Star, Building2, MapPin, ClipboardCheck, Scale, PackageCheck,
  Landmark, GraduationCap, Briefcase, ShieldCheck, Users, Wallet, QrCode,
  Sparkles, TrendingUp, Rocket, LineChart, Shield, Receipt, Compass,
  BadgePercent, Bot, Quote,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAppStore } from '@/store/use-app-store';
import { getPostBySlug, getRelatedPosts, ALL_POSTS } from '@/lib/blog';
import type { BlogBlock, BlogAccent } from '@/lib/blog/types';

const BLOG_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'map-pin': MapPin, 'clipboard-check': ClipboardCheck, scale: Scale,
  'package-check': PackageCheck, landmark: Landmark, 'graduation-cap': GraduationCap,
  briefcase: Briefcase, 'shield-check': ShieldCheck, users: Users,
  'building-2': Building2, wallet: Wallet, 'qr-code': QrCode, sparkles: Sparkles,
  'trending-up': TrendingUp, rocket: Rocket, 'line-chart': LineChart, shield: Shield,
  receipt: Receipt, star: Star, compass: Compass, 'badge-percent': BadgePercent,
  bot: Bot, 'book-open': BookOpen,
};

const ACCENT: Record<BlogAccent, { grad: string; chip: string; text: string; soft: string }> = {
  teal:    { grad: 'from-teal-500 via-emerald-500 to-teal-700',   chip: 'bg-teal-500/15 text-teal-600 dark:text-teal-300',    text: 'text-teal-600 dark:text-teal-300',    soft: 'bg-teal-500/[0.06]' },
  amber:   { grad: 'from-amber-400 via-orange-500 to-amber-600',  chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-300', text: 'text-amber-600 dark:text-amber-300',  soft: 'bg-amber-500/[0.06]' },
  rose:    { grad: 'from-rose-500 via-pink-500 to-rose-700',      chip: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',    text: 'text-rose-600 dark:text-rose-300',    soft: 'bg-rose-500/[0.06]' },
  violet:  { grad: 'from-violet-500 via-purple-500 to-violet-700', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', text: 'text-violet-600 dark:text-violet-300', soft: 'bg-violet-500/[0.06]' },
  emerald: { grad: 'from-emerald-500 via-green-500 to-emerald-700', chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300', text: 'text-emerald-600 dark:text-emerald-300', soft: 'bg-emerald-500/[0.06]' },
  orange:  { grad: 'from-orange-500 via-amber-500 to-orange-600',  chip: 'bg-orange-500/15 text-orange-600 dark:text-orange-300', text: 'text-orange-600 dark:text-orange-300', soft: 'bg-orange-500/[0.06]' },
  cyan:    { grad: 'from-cyan-500 via-sky-500 to-cyan-700',       chip: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300',    text: 'text-cyan-600 dark:text-cyan-300',    soft: 'bg-cyan-500/[0.06]' },
  lime:    { grad: 'from-lime-500 via-green-500 to-lime-700',     chip: 'bg-lime-500/15 text-lime-600 dark:text-lime-300',    text: 'text-lime-600 dark:text-lime-300',    soft: 'bg-lime-500/[0.06]' },
};

const CALLOUT_STYLE = {
  tip:     { icon: Lightbulb, cls: 'border-amber-500/30 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300' },
  info:    { icon: Info, cls: 'border-sky-500/30 bg-sky-500/[0.07] text-sky-700 dark:text-sky-300' },
  warning: { icon: AlertTriangle, cls: 'border-rose-500/30 bg-rose-500/[0.07] text-rose-700 dark:text-rose-300' },
  success: { icon: CheckCircle2, cls: 'border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-300' },
};

function slugify(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
}

function fmtDate(iso: string) {
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch { return iso; }
}

/* ── scroll-reveal wrapper ── */
function Reveal({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  return (
    <motion.div ref={ref} id={id} initial={{ opacity: 0, y: 18 }} animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }} transition={{ duration: 0.4, ease: 'easeOut' }} className={className}>
      {children}
    </motion.div>
  );
}

/* ── animated infographic ── */
function Infographic({ block, a }: { block: Extract<BlogBlock, { kind: 'infographic' }>; a: (typeof ACCENT)[BlogAccent] }) {
  return (
    <Reveal className="my-8">
      <figure className={`rounded-2xl border border-border/60 overflow-hidden ${a.soft}`}>
        <div className="px-5 pt-4">
          <figcaption className="text-sm font-bold text-foreground flex items-center gap-2">
            <LineChart className={`size-4 ${a.text}`} aria-hidden="true" /> {block.title}
          </figcaption>
          {block.caption && <p className="text-xs text-muted-foreground mt-0.5">{block.caption}</p>}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-border/40 mt-4">
          {block.stats.map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.92 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.35, delay: i * 0.07 }}
              className="bg-card p-4 text-center"
            >
              <div className={`text-xl sm:text-2xl font-extrabold ${a.text}`}>{s.value}</div>
              <div className="text-xs font-medium text-foreground mt-1 leading-snug">{s.label}</div>
              {s.note && <div className="text-[11px] text-muted-foreground mt-0.5">{s.note}</div>}
            </motion.div>
          ))}
        </div>
      </figure>
    </Reveal>
  );
}

export default function BlogPostPage() {
  const { selectedBlogSlug, setCurrentView, setSelectedBlogSlug, goBack } = useAppStore();

  /* Deep-link override: /?view=BLOG_POST&post=<slug> must win over any
     persisted slug, regardless of zustand rehydration timing. Applied once on
     first render so the correct post is picked immediately. */
  const [urlSlug] = useState(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('view');
    if (requested === 'BLOG_POST') return params.get('post');
    return null;
  });
  useEffect(() => {
    if (urlSlug && urlSlug !== selectedBlogSlug) setSelectedBlogSlug(urlSlug);
  }, [urlSlug]);

  const effectiveSlug = urlSlug || selectedBlogSlug || '';
  const post = useMemo(() => getPostBySlug(effectiveSlug) || ALL_POSTS[0], [effectiveSlug]);
  const a = ACCENT[post.accent];
  const related = useMemo(() => getRelatedPosts(post, 3), [post]);
  const [activeSection, setActiveSection] = useState('');

  /* SEO backlinks: resolve every internalLinks slug to a real post.
     Unresolvable slugs are dropped so we never render dead links. */
  const internalTargets = useMemo(
    () =>
      post.internalLinks.flatMap((l) => {
        const target = getPostBySlug(l.slug);
        return target ? [{ slug: l.slug, anchorText: l.anchorText, target }] : [];
      }),
    [post]
  );

  const headings = useMemo(
    () => post.blocks.filter((b): b is Extract<BlogBlock, { kind: 'h2' }> => b.kind === 'h2'),
    [post]
  );

  /* SEO: title, description, canonical hint, Article + FAQPage JSON-LD */
  useEffect(() => {
    document.title = `${post.seoTitle} | StayEg Blog`;
    const setMeta = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    setMeta('description', post.metaDescription);
    setMeta('keywords', post.keywords.join(', '));

    const LD_ID = 'stayeg-blog-jsonld';
    document.getElementById(LD_ID)?.remove();
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Article',
          headline: post.title,
          description: post.metaDescription,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt,
          author: { '@type': 'Organization', name: 'StayEg Editorial' },
          publisher: { '@type': 'Organization', name: 'StayEg' },
          keywords: post.keywords.join(', '),
          mainEntityOfPage: { '@type': 'WebPage', '@id': `https://stayeg.in/?view=BLOG_POST&post=${post.slug}` },
        },
        {
          '@type': 'FAQPage',
          mainEntity: post.faqs.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    };
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = LD_ID;
    script.textContent = JSON.stringify(ld);
    document.head.appendChild(script);
    window.scrollTo({ top: 0, behavior: 'auto' });
    return () => { document.getElementById(LD_ID)?.remove(); };
  }, [post]);

  /* scroll-spy for TOC */
  useEffect(() => {
    const ids = headings.map((h) => slugify(h.text));
    const onScroll = () => {
      let current = '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 140) current = id;
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [headings]);

  const openRelated = (slug: string) => {
    setSelectedBlogSlug(slug);
    setCurrentView('BLOG_POST');
  };

  const renderCta = (block: Extract<BlogBlock, { kind: 'cta' }>, i?: number) => {
    const map: Record<string, string> = {
      explore: 'PG_LISTING', claim: 'OWNER_CLAIM', signup: 'SIGNUP',
      pricing: 'PRICING', community: 'COMMUNITY',
    };
    return (
      <Reveal key={i} className="my-8">
        <div className={`rounded-2xl bg-gradient-to-r ${a.grad} p-6 text-white text-center shadow-lg`}>
          <h3 className="text-lg font-bold">{block.title}</h3>
          <p className="mt-1.5 text-sm text-white/90 max-w-xl mx-auto">{block.text}</p>
          <Button
            onClick={() => setCurrentView((map[block.target] || 'PG_LISTING') as never)}
            className="mt-4 bg-white text-foreground hover:bg-white/90 font-semibold shadow-md"
          >
            {block.label} <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Button>
        </div>
      </Reveal>
    );
  };

  const renderBlock = (b: BlogBlock, i: number) => {
    switch (b.kind) {
      case 'lead':
        return <Reveal key={i}><p className="text-base sm:text-lg text-muted-foreground leading-relaxed border-l-4 border-brand-teal/50 pl-4">{b.text}</p></Reveal>;
      case 'p':
        return <Reveal key={i}><p className="text-[15px] sm:text-base leading-relaxed text-foreground/90">{b.text}</p></Reveal>;
      case 'h2':
        return (
          <Reveal key={i} id={slugify(b.text)}>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight pt-4 scroll-mt-24">{b.text}</h2>
          </Reveal>
        );
      case 'h3':
        return (
          <Reveal key={i}>
            <h3 className="text-lg font-semibold tracking-tight pt-1">{b.text}</h3>
          </Reveal>
        );
      case 'image':
        return (
          <Reveal key={i}>
            <figure className="my-6 rounded-2xl overflow-hidden border border-border/60 bg-card">
              <img
                src={b.src}
                alt={b.alt}
                loading="lazy"
                className="w-full aspect-[16/9] object-cover"
              />
              {(b.caption || b.credit) && (
                <figcaption className="px-4 py-2.5 text-xs text-muted-foreground flex items-center justify-between gap-3">
                  <span>{b.caption}</span>
                  {b.credit && <span className="shrink-0 opacity-70">{b.credit}</span>}
                </figcaption>
              )}
            </figure>
          </Reveal>
        );
      case 'list':
        return (
          <Reveal key={i}>
            {b.title && <p className="text-sm font-semibold text-foreground mb-1.5">{b.title}</p>}
            <ul className="space-y-2 my-2">
              {b.items.map((it, j) => (
                <li key={j} className="flex gap-2.5 text-[15px] leading-relaxed text-foreground/90">
                  <span className={`mt-2 size-1.5 rounded-full bg-brand-teal shrink-0`} aria-hidden="true" />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        );
      case 'quote':
        return (
          <Reveal key={i}>
            <blockquote className="my-6 rounded-2xl border border-border/60 bg-muted/40 p-5">
              <Quote className={`size-5 ${a.text} mb-2`} aria-hidden="true" />
              <p className="text-[15px] italic leading-relaxed text-foreground/90">{b.text}</p>
              {b.attribution && <footer className="mt-2 text-xs text-muted-foreground">— {b.attribution}</footer>}
            </blockquote>
          </Reveal>
        );
      case 'callout': {
        const cs = CALLOUT_STYLE[b.variant];
        const CIcon = cs.icon;
        return (
          <Reveal key={i}>
            <div className={`my-6 rounded-2xl border p-4 flex gap-3 ${cs.cls}`}>
              <CIcon className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold">{b.title}</p>
                <p className="text-sm mt-0.5 opacity-90 leading-relaxed">{b.text}</p>
              </div>
            </div>
          </Reveal>
        );
      }
      case 'infographic':
        return <Infographic key={i} block={b} a={a} />;
      case 'steps':
        return (
          <Reveal key={i} className="my-6">
            {b.title && <p className="text-sm font-bold mb-3 flex items-center gap-2"><ListTree className={`size-4 ${a.text}`} aria-hidden="true" />{b.title}</p>}
            <ol className="space-y-3">
              {b.steps.map((s, j) => (
                <motion.li
                  key={j}
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-30px' }}
                  transition={{ duration: 0.3, delay: j * 0.06 }}
                  className="flex gap-3"
                >
                  <span className={`shrink-0 size-7 rounded-full ${a.chip} flex items-center justify-center text-xs font-bold`}>{j + 1}</span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{s.title}</p>
                    <p className="text-sm text-muted-foreground leading-relaxed mt-0.5">{s.text}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </Reveal>
        );
      case 'table':
        return (
          <Reveal key={i} className="my-6">
            <div className="rounded-2xl border border-border/60 overflow-hidden">
              {b.title && <div className={`px-4 py-2.5 text-sm font-bold ${a.soft}`}>{b.title}</div>}
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[520px]">
                  <thead>
                    <tr className="bg-muted/60">
                      {b.head.map((h, j) => <th key={j} className="text-left px-4 py-2.5 font-semibold whitespace-nowrap">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-t border-border/40">
                        {r.map((c, k) => <td key={k} className={`px-4 py-2.5 align-top ${k === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Reveal>
        );
      case 'checklist':
        return (
          <Reveal key={i} className="my-6">
            <div className="rounded-2xl border border-border/60 bg-card p-5">
              {b.title && <p className="text-sm font-bold mb-3 flex items-center gap-2"><CheckCircle2 className={`size-4 ${a.text}`} aria-hidden="true" />{b.title}</p>}
              <ul className="space-y-2">
                {b.items.map((it, j) => (
                  <li key={j} className="flex items-start gap-2.5 text-sm text-foreground/90">
                    <span className={`mt-0.5 size-4.5 h-4.5 w-4.5 rounded-md border ${a.text} flex items-center justify-center shrink-0`} aria-hidden="true">
                      <CheckCircle2 className="size-3" />
                    </span>
                    <span className="leading-relaxed">{it}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        );
      case 'cta':
        return renderCta(b, i);
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* ── article hero ── */}
      <div className={`relative overflow-hidden bg-gradient-to-br ${a.grad}`}>
        <svg className="absolute inset-0 w-full h-full opacity-20" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
          <circle cx="360" cy="10" r="70" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="360" cy="10" r="46" fill="none" stroke="white" strokeWidth="1.2" />
          <circle cx="30" cy="150" r="64" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="30" cy="150" r="40" fill="none" stroke="white" strokeWidth="1.1" />
        </svg>
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-8">
          <button
            onClick={() => (selectedBlogSlug ? setCurrentView('BLOG_LIST') : goBack())}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/95 hover:text-white mb-5 transition-colors"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> All articles
          </button>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/20 backdrop-blur-sm text-white px-2.5 py-1 rounded-full">{post.category}</span>
            <span className="text-xs text-white/85 flex items-center gap-1"><Clock className="size-3" aria-hidden="true" />{post.readMinutes} min read</span>
            <span className="text-xs text-white/85 flex items-center gap-1"><Calendar className="size-3" aria-hidden="true" />Updated {fmtDate(post.updatedAt)}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm">{post.title}</h1>
          <p className="mt-3 text-sm sm:text-base text-white/90 leading-relaxed max-w-2xl">{post.excerpt}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {post.tags.slice(0, 5).map((t) => (
              <span key={t} className="text-[11px] text-white/90 bg-white/15 backdrop-blur-sm px-2 py-0.5 rounded-full flex items-center gap-1">
                <Tag className="size-2.5" aria-hidden="true" /> {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── body ── */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {/* TOC */}
        {headings.length > 3 && (
          <nav aria-label="Table of contents" className="mb-8 rounded-2xl border border-border/60 bg-card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5 flex items-center gap-1.5">
              <ListTree className="size-3.5" aria-hidden="true" /> In this guide
            </p>
            <ol className="space-y-1.5">
              {headings.map((h) => {
                const id = slugify(h.text);
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); }}
                      className={`text-sm transition-colors flex items-center gap-2 ${activeSection === id ? `${a.text} font-semibold` : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <span className={`size-1.5 rounded-full ${activeSection === id ? 'bg-brand-teal' : 'bg-border'}`} aria-hidden="true" />
                      {h.text}
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <article className="space-y-4">
          {post.blocks.map(renderBlock)}
        </article>

        {/* ── internal links / SEO backlinks ── */}
        {internalTargets.length > 0 && (
          <section aria-labelledby="internal-links-heading" className="mt-12">
            <Reveal>
              <h2 id="internal-links-heading" className="text-lg font-bold tracking-tight flex items-center gap-2">
                <BookOpen className={`size-4.5 ${a.text}`} aria-hidden="true" /> Keep reading
              </h2>
              <p className="text-xs text-muted-foreground mt-1 mb-3">Guides this article links to — continue where you left off.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {internalTargets.map(({ slug, anchorText, target }) => {
                  const ta = ACCENT[target.accent];
                  const TIcon = BLOG_ICONS[target.icon] || BookOpen;
                  return (
                    <button
                      key={slug}
                      onClick={() => openRelated(slug)}
                      className="group text-left rounded-2xl border border-border/60 bg-card p-3.5 hover:border-brand-teal/40 hover:shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                      aria-label={`Read: ${target.title}`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`shrink-0 size-10 rounded-xl bg-gradient-to-br ${ta.grad} flex items-center justify-center`}
                          aria-hidden="true"
                        >
                          <TIcon className="size-4.5 text-white" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold leading-snug group-hover:text-brand-teal transition-colors line-clamp-2">
                            {target.title}
                          </span>
                          {anchorText !== target.title && (
                            <span className="block text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-1">{anchorText}</span>
                          )}
                          <span className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Clock className="size-3" aria-hidden="true" />
                            {target.readMinutes} min read &middot; {target.category}
                          </span>
                        </span>
                        <ArrowRight
                          className="size-4 shrink-0 mt-3 text-muted-foreground/60 group-hover:text-brand-teal group-hover:translate-x-0.5 transition-all"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </Reveal>
          </section>
        )}

        {/* ── FAQ (AEO) ── */}
        <section aria-labelledby="faq-heading" className="mt-12">
          <Reveal>
            <h2 id="faq-heading" className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
              <HelpCircle className={`size-5 ${a.text}`} aria-hidden="true" /> Frequently asked questions
            </h2>
            <Accordion type="single" collapsible className="mt-4">
              {post.faqs.map((f, i) => (
                <AccordionItem key={i} value={`faq-${i}`}>
                  <AccordionTrigger className="text-left text-[15px] font-semibold hover:no-underline">{f.q}</AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </section>

        {/* ── authoritative references ── */}
        {post.externalLinks.length > 0 && (
          <section aria-labelledby="refs-heading" className="mt-10">
            <Reveal>
              <h2 id="refs-heading" className="text-lg font-bold tracking-tight">Sources & further reading</h2>
              <p className="text-xs text-muted-foreground mt-1 mb-3">Hand-picked, authoritative pages used while writing this guide.</p>
              <ul className="grid sm:grid-cols-2 gap-2">
                {post.externalLinks.map((l) => (
                  <li key={l.url}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start gap-2 rounded-xl border border-border/60 bg-card p-3 hover:border-brand-teal/40 hover:shadow-sm transition-all group"
                    >
                      <ExternalLink className="size-4 mt-0.5 text-muted-foreground group-hover:text-brand-teal shrink-0" aria-hidden="true" />
                      <span>
                        <span className="text-sm font-medium group-hover:text-brand-teal transition-colors">{l.label}</span>
                        <span className="block text-xs text-muted-foreground mt-0.5 leading-snug">{l.description}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </Reveal>
          </section>
        )}

        {/* ── related posts ── */}
        <section aria-labelledby="related-heading" className="mt-10">
          <Reveal>
            <h2 id="related-heading" className="text-lg font-bold tracking-tight">Related articles</h2>
            <div className="mt-3 grid sm:grid-cols-3 gap-3">
              {related.map((r) => {
                const ra = ACCENT[r.accent];
                const RIcon = BLOG_ICONS[r.icon] || BookOpen;
                return (
                  <button
                    key={r.slug}
                    onClick={() => openRelated(r.slug)}
                    className="group text-left rounded-2xl border border-border/60 bg-card overflow-hidden hover:border-brand-teal/40 hover:shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
                    aria-label={`Read: ${r.title}`}
                  >
                    <div className={`h-20 bg-gradient-to-br ${ra.grad} flex items-center justify-center`}>
                      <RIcon className="size-6 text-white/95" aria-hidden="true" />
                    </div>
                    <div className="p-3">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{r.category}</p>
                      <p className="text-sm font-semibold leading-snug mt-1 group-hover:text-brand-teal transition-colors line-clamp-3">{r.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1"><Clock className="size-3" aria-hidden="true" />{r.readMinutes} min read</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Reveal>
        </section>

        {/* ── bottom nav ── */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 pb-8">
          <Button variant="outline" onClick={() => setCurrentView('BLOG_LIST')} className="rounded-xl">
            <ArrowLeft className="size-4 mr-1.5" aria-hidden="true" /> All articles
          </Button>
          <Button onClick={() => setCurrentView('PG_LISTING')} className={`rounded-xl bg-gradient-to-r ${a.grad} text-white border-0`}>
            Explore PGs on StayEg <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
