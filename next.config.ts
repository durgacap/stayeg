import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "*.space.z.ai",
  ],
  serverExternalPackages: ['bcryptjs', 'jsonwebtoken', 'razorpay', 'resend'],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "https", hostname: "z-cdn.chatglm.cn" },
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
};
export default nextConfig;
