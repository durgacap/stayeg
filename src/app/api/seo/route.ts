// ================================================================
// SEO API — Returns SEO metadata and sitemap
// ================================================================

import { NextRequest, NextResponse } from 'next/server';

const SITE_URL = 'https://stayeg.vercel.app';

// SEO metadata for the platform
const siteMeta = {
  siteName: 'StayEg',
  tagline: "India's #1 Smart PG Platform",
  description:
    "India's most trusted paying guest (PG) platform. Browse 10,000+ verified PGs across 20+ cities. Book instantly with zero brokerage.",
  url: SITE_URL,
  locale: 'en_IN',
  language: 'en',
  author: 'StayEg',
  twitterHandle: '@stayeg',
};

// Cities for sitemap
const CITIES = [
  'Bangalore', 'Delhi', 'Mumbai', 'Pune', 'Hyderabad', 'Chennai',
  'Kolkata', 'Jaipur', 'Ahmedabad', 'Gurgaon', 'Noida', 'Chandigarh',
  'Kochi', 'Indore', 'Coimbatore',
];

// Pages for sitemap
const STATIC_PAGES = [
  { url: '/', priority: '1.0', changeFreq: 'daily' },
  { url: '/pricing', priority: '0.8', changeFreq: 'weekly' },
  { url: '/terms', priority: '0.3', changeFreq: 'monthly' },
  { url: '/privacy', priority: '0.3', changeFreq: 'monthly' },
];

// GET: Returns SEO metadata as JSON
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format');

  // Return sitemap XML
  if (format === 'sitemap') {
    const sitemap = generateSitemap();
    return new NextResponse(sitemap, {
      headers: {
        'Content-Type': 'application/xml',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  // Return robots.txt
  if (format === 'robots') {
    const robots = generateRobotsTxt();
    return new NextResponse(robots, {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  // Return SEO metadata JSON
  return NextResponse.json(siteMeta, {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function generateSitemap(): string {
  const today = new Date().toISOString().split('T')[0];

  const staticUrls = STATIC_PAGES.map((page) => `
  <url>
    <loc>${SITE_URL}${page.url}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changeFreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`);

  const cityUrls = CITIES.map((city) => `
  <url>
    <loc>${SITE_URL}/explore?city=${encodeURIComponent(city)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls.join('')}
${cityUrls.join('')}
</urlset>`;
}

function generateRobotsTxt(): string {
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/

Sitemap: ${SITE_URL}/api/seo?format=sitemap
`;
}
