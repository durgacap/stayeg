import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: [
    "*.space.z.ai",
    // The preview gateway serves the app on preview-<bot>.space-z.ai
    // (hyphen domain — distinct from space.z.ai). Without this entry the
    // Next dev cross-origin guard blocks /_next assets and the preview
    // renders a blank page.
    "*.space-z.ai",
    // AI Studio Cloud Run preview/shared origins (Next.js 16 blocks cross-origin
    // /_next dev resources without these entries, causing the preview to stall).
    "ais-dev-bgo5cnmxklar7qstxgi6y2-795614092920.asia-northeast1.run.app",
    "ais-pre-bgo5cnmxklar7qstxgi6y2-795614092920.asia-northeast1.run.app",
    "*.run.app",
  ],
  // msedge-tts must stay unbundled: the WebSocket handshake + SecMsGec token
  // generation break when webpack/turbopack transforms the package (empty
  // audio responses). Running it from node_modules keeps the voices working.
  serverExternalPackages: ['bcryptjs', 'jsonwebtoken', 'razorpay', 'resend', 'msedge-tts'],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "https", hostname: "z-cdn.chatglm.cn" },
      // Directory-imported PGs may carry picsum/placeholder photos — a
      // non-whitelisted host used to hard-crash the whole My Stay view.
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
    ],
    // Serve optimized WebP quickly and cache aggressively — the PG photos
    // come from a remote CDN (~300 KB each) and 24 cards per page used to
    // pull ~7 MB of raw JPEGs, which felt like "PGs not loading" on
    // slower (mobile) networks. Next image optimizer resizes to card size
    // and converts to WebP (~10x smaller), cached after first request.
    formats: ["image/webp"],
    minimumCacheTTL: 86400,
  },
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  // The admin-only project report API reads the designed report files from
  // docs/ at runtime — include them in the serverless bundle (needed on Vercel).
  outputFileTracingIncludes: {
    '/api/admin/project-report': ['./docs/**'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
        ],
      },
    ];
  },
};
export default nextConfig;
