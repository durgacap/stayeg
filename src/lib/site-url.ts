/**
 * Single source of truth for StayEg's canonical public URL.
 * Defaults to the live Vercel production domain (https://stayeg.vercel.app).
 * Override via NEXT_PUBLIC_APP_URL or APP_URL when attaching a custom domain.
 */
export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    'https://stayeg.vercel.app';
  return raw.trim().replace(/\/+$/, '');
}

export const SITE_URL = getSiteUrl();
