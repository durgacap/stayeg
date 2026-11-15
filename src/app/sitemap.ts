import type { MetadataRoute } from "next";

/**
 * StayEg is a single-page application — all views (home, explore, listing
 * details, pricing, legal pages) are rendered client-side at "/". Only real,
 * crawlable routes belong here; non-existent paths cause crawl errors.
 */
const SITE_URL = "https://stayeg.in";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date().toISOString();

  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
  ];
}
