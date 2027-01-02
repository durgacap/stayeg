import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Providers } from "@/components/layout/providers";
import { SITE_URL } from "@/lib/site-url";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Accessibility (WCAG 1.4.4): pinch-zoom must stay available — no maximumScale/userScalable lock
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0E7490" },
    { media: "(prefers-color-scheme: dark)", color: "#0E7490" },
  ],
};

const SEO_TITLE = "StayEg – Find PGs in Bangalore | Zero Brokerage";
const SEO_DESCRIPTION =
  "Explore 2,400+ real PGs in Bangalore with zero brokerage. 100% free for tenants. First 1,000 PG owners get 1 year free management (*T&C apply).";
const GOOGLE_SITE_VERIFICATION =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() ||
  "V6VnwKkWf4VZ_Kk7pANHniRDMrP_3nrcHZyBm0IJpTA";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SEO_TITLE,
    template: "%s | StayEg",
  },
  description: SEO_DESCRIPTION,
  applicationName: "StayEg",
  keywords: [
    "PG in Bangalore",
    "PG near me",
    "paying guest accommodation",
    "PG in Koramangala",
    "PG in BTM Layout",
    "PG in HSR Layout",
    "PG in Indiranagar",
    "PG in Whitefield",
    "PG in Electronic City",
    "boys PG Bangalore",
    "girls PG Bangalore",
    "unisex PG Bangalore",
    "PG without brokerage",
    "PG management software",
    "PG owner app",
    "co-living Bangalore",
    "student accommodation Bangalore",
    "PG with food",
    "StayEg",
  ],
  authors: [{ name: "StayEg", url: SITE_URL }],
  creator: "StayEg",
  publisher: "StayEg",
  category: "Real Estate & Accommodation",
  ...(GOOGLE_SITE_VERIFICATION
    ? { verification: { google: GOOGLE_SITE_VERIFICATION } }
    : {}),
  openGraph: {
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    siteName: "StayEg",
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "StayEg – Find PGs in Bangalore with Zero Brokerage",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    images: ["/og-image.png"],
    creator: "@stayeg",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/icon.svg", sizes: "180x180" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "StayEg",
    startupImage: "/icon-512.png",
  },
  formatDetection: {
    telephone: true,
    email: true,
    address: true,
  },
  alternates: {
    canonical: SITE_URL,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

// JSON-LD Structured Data for Google rich results
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "StayEg",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/logo.svg`,
        width: 200,
        height: 200,
      },
      description: SEO_DESCRIPTION,
      address: {
        "@type": "PostalAddress",
        addressLocality: "Bangalore",
        addressRegion: "Karnataka",
        addressCountry: "IN",
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        url: `${SITE_URL}/?view=CONTACT`,
        availableLanguage: ["English", "Hindi"],
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "StayEg",
      description: SEO_DESCRIPTION,
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/?view=EXPLORE&search={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "StayEg",
      url: SITE_URL,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "All",
      description: SEO_DESCRIPTION,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
        description: "100% free for tenants. First 1,000 PG owners get 1 year free management (*T&C apply).",
      },
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "Is StayEg free for tenants?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. StayEg is 100% free for tenants to search PGs, view surrounding places, send booking requests, raise complaints, and join local communities with zero brokerage.",
          },
        },
        {
          "@type": "Question",
          name: "How many PGs are listed on StayEg?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "StayEg currently lists 2,400+ real PG listings in Bangalore, with more being added regularly. Owner verification is actively underway, and directory listings are clearly labelled.",
          },
        },
        {
          "@type": "Question",
          name: "What is the First 1,000 PG Owners 1-Year Free offer?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The first 1,000 eligible PG owners who apply through StayEg receive 1 year of free PG management software. Terms and conditions apply, subject to ownership verification.",
          },
        },
        {
          "@type": "Question",
          name: "How can a PG owner claim an existing listing?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "PG owners can find their property on StayEg and submit an ownership claim via the Claim Existing Listing form. Our team reviews every claim manually before issuing a Verified badge.",
          },
        },
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ThemeProvider>
          <Providers>
            {children}
            <Toaster />
          </Providers>
        </ThemeProvider>
        {/* PWA service worker registration (network-first — safe for dynamic content) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if ('serviceWorker' in navigator && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') { window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js').catch(function() {}); }); }`,
          }}
        />
      </body>
    </html>
  );
}
