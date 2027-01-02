import type { MetadataRoute } from 'next';
import { ALL_POSTS } from '@/lib/blog';
import { SITE_URL } from '@/lib/site-url';

/**
 * Dynamic XML sitemap served at /sitemap.xml.
 * Includes the homepage, QR join route, public views, Bangalore launch areas,
 * and all published StayEg blog articles so Google can discover and index them.
 */
const PUBLIC_VIEWS: Array<{ view: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' }> = [
  { view: 'EXPLORE', priority: 0.95, changeFrequency: 'daily' },
  { view: 'CLAIM_OFFER', priority: 0.9, changeFrequency: 'weekly' },
  { view: 'OWNER_CLAIM', priority: 0.85, changeFrequency: 'weekly' },
  { view: 'PRICING', priority: 0.8, changeFrequency: 'weekly' },
  { view: 'COMMUNITY', priority: 0.8, changeFrequency: 'daily' },
  { view: 'HOW_IT_WORKS', priority: 0.75, changeFrequency: 'monthly' },
  { view: 'ABOUT', priority: 0.7, changeFrequency: 'monthly' },
  { view: 'HELP', priority: 0.7, changeFrequency: 'monthly' },
  { view: 'CONTACT', priority: 0.65, changeFrequency: 'monthly' },
  { view: 'SAFE_USE', priority: 0.5, changeFrequency: 'monthly' },
  { view: 'TERMS', priority: 0.3, changeFrequency: 'monthly' },
  { view: 'PRIVACY', priority: 0.3, changeFrequency: 'monthly' },
  { view: 'REFUND_POLICY', priority: 0.3, changeFrequency: 'monthly' },
  { view: 'BLOG_LIST', priority: 0.85, changeFrequency: 'daily' },
];

const BANGALORE_AREAS = [
  'Koramangala',
  'BTM Layout',
  'HSR Layout',
  'Indiranagar',
  'Whitefield',
  'Electronic City',
  'Marathahalli',
  'Bellandur',
  'JP Nagar',
  'Jayanagar',
  'Hebbal',
  'Manyata Tech Park',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date().toISOString();

  const core: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/join`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
  ];

  const views: MetadataRoute.Sitemap = PUBLIC_VIEWS.map((item) => ({
    url: `${SITE_URL}/?view=${item.view}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  const areas: MetadataRoute.Sitemap = BANGALORE_AREAS.map((area) => ({
    url: `${SITE_URL}/?view=EXPLORE&search=${encodeURIComponent(area)}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const posts: MetadataRoute.Sitemap = ALL_POSTS.map((p) => ({
    url: `${SITE_URL}/?view=BLOG_POST&post=${encodeURIComponent(p.slug)}`,
    lastModified: p.updatedAt || now,
    changeFrequency: 'weekly',
    priority: 0.75,
  }));

  return [...core, ...views, ...areas, ...posts];
}
