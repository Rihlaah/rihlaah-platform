import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import createNextIntlPlugin from 'next-intl/plugin';

import { adminAreaRedirects } from '@/lib/auth/admin-app-redirect';
import { resolveBuildInfo } from '@/lib/build-info';
import { posthogProxyRewrites } from '@/lib/observability/posthog/posthog-proxy';
import { staffPageRedirects } from '@/lib/routing/staff-pages';
import { hostPinnedCorsHeaderRule } from '@/lib/security/host-pinned-cors';
import { bookingServerActionOrigins } from '@/lib/utils/booking-domain-utils';

import type { NextConfig } from 'next';

const SUPABASE_PUBLIC_STORAGE_PATH = '/storage/v1/object/public/**';

/**
 * Hosts `next/image` may load Supabase storage objects from.
 *
 * Card #260 put production on a custom domain (`api.rihlaah.com`), which the
 * `*.supabase.co` wildcard does not match — and an unlisted host makes
 * `next/image` answer 400, so every stored image disappears at once. The
 * configured host is derived from the same env var the clients use, so the
 * next domain change needs no edit here.
 *
 * The wildcard stays: dev and staging remain on the Supabase-provided host,
 * and image URLs already written to the database still point there.
 */
function supabaseImagePatterns() {
  const supabaseProvidedHost = {
    protocol: 'https' as const,
    hostname: '*.supabase.co',
    pathname: SUPABASE_PUBLIC_STORAGE_PATH,
  };

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) {
    return [supabaseProvidedHost];
  }

  try {
    const { hostname } = new URL(configuredUrl);
    if (hostname.endsWith('.supabase.co')) {
      return [supabaseProvidedHost];
    }
    return [
      supabaseProvidedHost,
      { protocol: 'https' as const, hostname, pathname: SUPABASE_PUBLIC_STORAGE_PATH },
    ];
  } catch {
    return [supabaseProvidedHost];
  }
}

function readPackageVersion(): string {
  return JSON.parse(readFileSync('package.json', 'utf8')).version;
}

function readLocalGitSha() {
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}

// Card #557: the footer under every page shows these, so a reported problem
// can be tied to an exact deployment. Resolved once at build time.
const { version, versionLabel, build } = resolveBuildInfo({
  version: readPackageVersion(),
  vercelSha: process.env.VERCEL_GIT_COMMIT_SHA,
  gitSha: readLocalGitSha(),
  gitBranch: process.env.VERCEL_GIT_COMMIT_REF,
});

// Card #650: the invoice PDF embeds font files it reads from disk at runtime
// (src/lib/services/invoice/invoice-pdf-fonts.ts). These routes render it: the
// organizer download, the amendment mail and the invoice page's mail action.
const INVOICE_PDF_FONT_FILES = ['./public/fonts/invoice/*.ttf'];
const INVOICE_PDF_ROUTES = [
  '/api/organizer/bookings/\\[bookingId\\]/invoices/\\[invoiceId\\]/pdf',
  '/api/internal/send-booking-amendment',
  '/dashboard/organisator/boekingen/\\[id\\]/invoice',
];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: Object.fromEntries(
    INVOICE_PDF_ROUTES.map((route) => [route, INVOICE_PDF_FONT_FILES]),
  ),
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
    // Card #755: with the release channel (`1.5.0-dev`), for the footer and Sentry.
    NEXT_PUBLIC_APP_VERSION_LABEL: versionLabel,
    NEXT_PUBLIC_APP_BUILD: build,
    // Card #667: the browser derives its Sentry/PostHog environment from
    // these when its host is not a known app host.
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV ?? '',
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF ?? '',
  },
  // Issue #676: ZAP flags `X-Powered-By: Next.js` as information leakage.
  poweredByHeader: false,
  images: {
    remotePatterns: supabaseImagePatterns(),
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
  async redirects() {
    // Card #279: the admin area lives in rihlaah-admin now.
    // Card #869: the staff pages moved to /medewerkers.
    return [...adminAreaRedirects(process.env.NEXT_PUBLIC_ADMIN_URL), ...staffPageRedirects()];
  },
  async rewrites() {
    // Card #667: same-origin proxy to PostHog Cloud EU. src/proxy.ts leaves
    // /ingest/* alone on every host (see isPosthogProxyRequest).
    return posthogProxyRewrites(process.env.NEXT_PUBLIC_POSTHOG_KEY);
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
          // Content-Security-Policy is NOT set here: it carries a per-request
          // nonce and is built in src/proxy.ts. headers() can only emit one
          // fixed value for every response, which is what forced 'unsafe-inline'
          // (ZAP alert 10055). Static assets under /_next/static are outside the
          // middleware matcher and get no CSP, which is correct — a policy on a
          // subresource governs nothing, and ZAP only inspects HTML responses.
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
        // Card #618: /activeren?token=<raw> must not leak through a Referer,
        // not even to our own static assets, which load before the page's
        // <meta name="referrer"> is parsed. Declared after the catch-all so
        // this value wins.
        source: '/activeren',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        // Card #587: the mailed reset and e-mail change links carry a token in
        // the query string until the page has read it. Same reasoning as above.
        source: '/:linkPage(reset-password|e-mail-bevestigen|e-mail-herstellen)',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        // Card #768: the personal Hajj package link, on the shared booking host and (without the
        // organization) on its own domain. headers() matches the address before the rewrite.
        source: '/hadj/:season/pakket',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        source: '/hadj/:orgSlug/:season/pakket',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        // The pages of src/lib/private-link/private-link-pages.ts (written out: this file cannot
        // load a module with imports of its own). src/proxy.ts redirects the mailed token out of
        // their address, and nothing on the page reports where it was opened. The robots header
        // is there before the page's own meta tag, which is streamed (card #838).
        source: '/:privateLink(booking/complete-profile|pelgrim/update-passport)',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      hostPinnedCorsHeaderRule(),
    ];
  },
};

// Card #703: translations through next-intl, without locale routing (no
// /en/... prefixes); the request locale is decided in src/lib/i18n/request.ts.
const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

export default withNextIntl(nextConfig);
