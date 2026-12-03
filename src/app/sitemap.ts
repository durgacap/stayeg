import type { MetadataRoute } from "next";
import { ALL_POSTS } from "@/lib/blog";

/**
 * StayEg is a single-page application — all views (home, explore, listing
 * details, pricing, legal pages) are rendered client-side at "/". Only real,
 * crawlable routes belong here; non-existent paths cause crawl errors.
 *
 * Blog articles are reachable as deep links on "/" (/?view=BLOG_POST&post=slug)
 * and are listed individually so search engines can index every article.
 */
const SITE_URL = "https://stayeg.in";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date().toISOString();

  const core: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/?view=BLOG_LIST`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  const posts: MetadataRoute.Sitemap = ALL_POSTS.map((p) => ({
    url: `${SITE_URL}/?view=BLOG_POST&post=${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  return [...core, ...posts];
}
