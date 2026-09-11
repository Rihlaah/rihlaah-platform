import { bookingServerActionOrigins } from '@/lib/utils/booking-domain-utils';

import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const isVercelPreview = process.env.VERCEL_ENV === 'preview';
const allowsVercelToolbar = isDev || isVercelPreview;

const vercelToolbarHost = allowsVercelToolbar ? ' https://vercel.live' : '';
const vercelToolbarImgHosts = allowsVercelToolbar ? ' https://vercel.live https://vercel.com' : '';
const vercelToolbarFontHosts = allowsVercelToolbar
  ? ' https://vercel.live https://assets.vercel.com'
  : '';
const vercelToolbarConnectHosts = allowsVercelToolbar
  ? ' https://vercel.live https://*.pusher.com wss://*.pusher.com'
  : '';
const devLocalSupabaseHosts = isDev
  ? ' http://127.0.0.1:54321 ws://127.0.0.1:54321 http://localhost:54321 ws://localhost:54321'
  : '';

// Card #156: the browser Sentry SDK (src/instrumentation-client.ts) posts
// error events straight to Sentry's ingest endpoint. Only relax the CSP when
// a DSN is actually configured for this build, so environments without
// Sentry keep the tighter policy unchanged.
const sentryConnectHosts = process.env.NEXT_PUBLIC_SENTRY_DSN
  ? ' https://*.sentry.io https://*.ingest.sentry.io'
  : '';

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}${vercelToolbarHost} https://www.googletagmanager.com`,
  `style-src 'self' 'unsafe-inline'${vercelToolbarHost}`,
  `img-src 'self' data: blob: https://*.supabase.co${vercelToolbarImgHosts} https://*.google-analytics.com`,
  `font-src 'self' data:${vercelToolbarFontHosts}`,
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co${devLocalSupabaseHosts}${vercelToolbarConnectHosts}${sentryConnectHosts} https://*.google-analytics.com https://www.googletagmanager.com`,
  `frame-src 'self'${vercelToolbarHost}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
      // Card #190: the booking flow answers on book.rihlaah.com and on the
      // organizations' own domains, so a Server Action's `origin` is one of
      // those while the forwarded host is this deployment's. Without the
      // booking hosts listed here Next.js reads that as CSRF and returns 500
      // — which is what broke applying a discount code through the proxy.
      // Read at build time, like the rest of this file; adding a custom domain
      // already requires a redeploy (docs/features/CUSTOM_BOOKING_DOMAINS.md).
      allowedOrigins: bookingServerActionOrigins(),
    },
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          // ZAP baseline rule 90004: opt every document into cross-origin
          // isolation. `same-origin` COOP is safe here because the only
          // `window.open` callers open same-origin blob: URLs, which stay in
          // the same browsing-context group. COEP `credentialless` (accepted by
          // ZAP next to `require-corp`) is deliberate: Supabase storage images
          // and the GA/GTM scripts carry no Cross-Origin-Resource-Policy, so
          // `require-corp` would block them while `credentialless` merely
          // strips credentials from those no-cors loads.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
        ],
      },
      {
        // ZAP baseline rule 10098: Vercel serves prerendered pages and
        // /_next/static output with `Access-Control-Allow-Origin: *`. Nothing
        // reads this app cross-origin (the partner proxies forward /_next on
        // their own host), and `headers()` can only set a header, not remove
        // it, so pin it to the requesting host instead of the wildcard.
        source: '/:path*',
        has: [{ type: 'host', value: '(?<host>.*)' }],
        headers: [{ key: 'Access-Control-Allow-Origin', value: 'https://:host' }],
      },
    ];
  },
};

export default nextConfig;
