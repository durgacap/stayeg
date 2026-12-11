/**
 * StayEg Blog — content model
 * ============================
 * Blog posts are structured content blocks (not raw markdown) so the reader
 * view can render rich, animated infographics, checklists, FAQ accordions and
 * tables with StayEg design tokens. Every block is typed and validated by the
 * compiler itself.
 */

export type BlogBlock =
  | { kind: 'p'; text: string }
  | { kind: 'lead'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'image'; src: string; alt: string; caption?: string; credit?: string }
  | { kind: 'list'; title?: string; items: string[]; ordered?: boolean }
  | { kind: 'quote'; text: string; attribution?: string }
  | { kind: 'callout'; variant: 'tip' | 'info' | 'warning' | 'success'; title: string; text: string }
  | { kind: 'infographic'; title: string; caption?: string; stats: { value: string; label: string; note?: string }[]; variant?: number }
  | { kind: 'steps'; title?: string; steps: { title: string; text: string }[] }
  | { kind: 'table'; title?: string; head: string[]; rows: string[][] }
  | { kind: 'checklist'; title?: string; items: string[] }
  | { kind: 'cta'; title: string; text: string; target: 'explore' | 'claim' | 'signup' | 'pricing' | 'community'; label: string };

export interface BlogFaq {
  q: string;
  a: string;
}

export interface BlogExternalLink {
  label: string;
  url: string;
  description: string;
}

export interface BlogInternalLink {
  slug: string;
  anchorText: string;
}

export type BlogAccent = 'teal' | 'amber' | 'rose' | 'violet' | 'emerald' | 'orange' | 'cyan' | 'lime';

export interface BlogPostData {
  /** URL-style unique id, e.g. "pg-living-guide-bangalore-2026" */
  slug: string;
  title: string;
  /** ≤ 60 chars, used in <title> when the post is open */
  seoTitle: string;
  /** ≤ 160 chars meta description */
  metaDescription: string;
  excerpt: string;
  category: string;
  tags: string[];
  keywords: string[];
  readMinutes: number;
  publishedAt: string; // ISO date
  updatedAt: string;   // ISO date
  featured?: boolean;
  accent: BlogAccent;
  /** lucide icon name from the BLOG_ICON_MAP in blog-post view */
  icon: string;
  blocks: BlogBlock[];
  faqs: BlogFaq[];
  /** further reading inside StayEg */
  internalLinks: BlogInternalLink[];
  /** authoritative outbound references (real, public, stable URLs only) */
  externalLinks: BlogExternalLink[];
}

export const BLOG_CATEGORIES = [
  'Guides',
  'PG Owners',
  'Tenants',
  'Industry',
  'StayEg',
  'Policy & Safety',
] as const;
