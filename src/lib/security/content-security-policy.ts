/**
 * The Content-Security-Policy sent with every HTML response.
 *
 * This lives here rather than in `next.config.ts` because the policy carries a
 * per-request nonce, so it has to be built in `src/proxy.ts` at request
 * time. `next.config.ts` can only emit one fixed header value for every
 * response, which is what forced `'unsafe-inline'` before (ZAP alert 10055).
 *
 * How the nonce reaches the markup: middleware puts the finished policy on the
 * *request* headers, Next.js parses `script-src` out of it while server
 * rendering, and stamps the nonce onto every inline script it emits — plus any
 * `next/script` component, which picks the value up from React context. Nothing
 * in the app has to thread the nonce through by hand.
 *
 * Because a nonce only exists per request, every HTML route must render
 * dynamically; `src/app/layout.tsx` calls `connection()` to guarantee that.
 */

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

// Card #690: Cloudflare Turnstile loads api.js and renders in an iframe from
// this host. Allowed only when a site key is configured for this build, so
// environments without the captcha keep the tighter policy unchanged.
const turnstileHost = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  ? ' https://challenges.cloudflare.com'
  : '';

/**
 * The Supabase origin this build actually talks to, derived from the same env
 * var the clients use rather than hardcoded.
 *
 * Card #260 moved production onto a custom domain (`api.rihlaah.com`), which
 * the `*.supabase.co` wildcard below does NOT cover. A missing origin here
 * fails silently and totally: the browser blocks every PostgREST call and the
 * realtime socket, leaving only a console error. Deriving it means the next
 * domain change needs no edit to this file.
 *
 * The wildcard stays alongside it: dev and staging remain on the
 * Supabase-provided host, and storage URLs already written to the database
 * still point there.
 */
function configuredSupabaseOrigin(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) {
    return '';
  }
  try {
    return new URL(configuredUrl).origin;
  } catch {
    return '';
  }
}

/** The `wss://` form of an `https://` origin, for the realtime socket. */
function websocketOrigin(httpsOrigin: string): string {
  return httpsOrigin.replace(/^https:/, 'wss:');
}

const supabaseOrigin = configuredSupabaseOrigin();
const supabaseImgHost = supabaseOrigin ? ` ${supabaseOrigin}` : '';
const supabaseConnectHosts = supabaseOrigin
  ? ` ${supabaseOrigin} ${websocketOrigin(supabaseOrigin)}`
  : '';

/**
 * Inline `style` attributes cannot carry a nonce — only `<style>` elements can.
 * React writes them for any `style={{ … }}` prop, which the booking templates
 * and sonner's Toaster rely on, so they are allowed through `style-src-attr`.
 * ZAP's rule reads `style-src` (elements) and is satisfied by the nonce there;
 * allowing attribute styles is a CSS-injection surface, never script execution.
 */
const STYLE_ATTRIBUTE_SOURCES = "style-src-attr 'unsafe-inline'";

/** 128 bits of entropy, the amount the CSP spec recommends for a nonce. */
const NONCE_BYTE_LENGTH = 16;

/** A fresh base64 nonce. Edge-runtime safe: no Node crypto, no Buffer. */
export function createCspNonce(): string {
  const randomBytes = new Uint8Array(NONCE_BYTE_LENGTH);
  crypto.getRandomValues(randomBytes);
  return btoa(String.fromCharCode(...randomBytes));
}

// Meta pixel: fbevents.js from connect.facebook.net, beacons to facebook.com.
const META_PIXEL_HOSTS = 'https://www.facebook.com https://connect.facebook.net';

function scriptSources(nonce: string): string {
  // No 'strict-dynamic': it would make browsers ignore the host allowlist
  // below, which still has to load gtag.js and the Vercel toolbar. A nonce on
  // its own is already enough to disable 'unsafe-inline' per the CSP spec.
  // googletagmanager.com covers both gtag.js and an organization's GTM
  // container (gtm.js) plus the gtag.js it loads. The Meta pixel (OrgMetaPixel)
  // is allow-listed explicitly below; other vendors' hosts would still need a
  // deliberate, separate decision.
  const devEval = isDev ? " 'unsafe-eval'" : '';
  return `script-src 'self' 'nonce-${nonce}'${devEval}${vercelToolbarHost}${turnstileHost} https://www.googletagmanager.com https://connect.facebook.net`;
}

/**
 * Sonner injects its stylesheet as a <style> element from module scope, with no
 * way to pass a nonce (sonner 2.0.8, the latest). Two hashes let that through:
 * the empty element it appends first, then the CSS it fills in. Both were
 * computed from `node_modules/sonner/dist/index.mjs`.
 *
 * A sonner upgrade changes the second hash and the injection starts being
 * blocked again — that is cosmetic, not a breakage, because `globals.css` also
 * imports the same stylesheet. The only symptom would be these two CSP
 * violations returning to the console; regenerate the hash to silence them.
 */
const SONNER_STYLE_HASHES =
  "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=' " +
  "'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY='";

function styleSources(nonce: string): string {
  // The dev overlay and Turbopack's HMR inject unnonced <style> elements, so
  // development keeps a bare 'unsafe-inline'. Adding a nonce or hash there
  // would make browsers ignore it and leave the overlay unstyled.
  // The Vercel toolbar (feedback.js) does the same on preview deployments, one
  // un-nonced <style> per injection. Style elements cannot execute script, and
  // production never takes this branch, so it keeps nonce + hashes.
  if (isDev || isVercelPreview) {
    return `style-src 'self' 'unsafe-inline'${vercelToolbarHost}`;
  }
  return `style-src 'self' 'nonce-${nonce}' ${SONNER_STYLE_HASHES}${vercelToolbarHost}`;
}

// Where GA4 sends its beacons (fetch/sendBeacon, with an image fallback). A
// property with Google signals switched on — Celebrity Hajj's, for one — also
// sends to analytics.google.com, www.google.com and doubleclick; blocking
// those drops every event, not just the advertising ones.
const GA4_BEACON_HOSTS =
  ' https://*.google-analytics.com https://*.analytics.google.com https://analytics.google.com' +
  ' https://www.google.com https://*.g.doubleclick.net';

// The thumbnail of a trip's video tile in the dashboard (card #757); img-src only.
const YOUTUBE_THUMBNAIL_HOST = 'https://i.ytimg.com';

const YOUTUBE_FRAME_HOSTS = 'https://www.youtube.com https://www.youtube-nocookie.com';

/** Builds the full policy for one request. */
export function buildContentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    scriptSources(nonce),
    styleSources(nonce),
    STYLE_ATTRIBUTE_SOURCES,
    `img-src 'self' data: blob: https://*.supabase.co${supabaseImgHost}${vercelToolbarImgHosts}${GA4_BEACON_HOSTS} ${META_PIXEL_HOSTS} ${YOUTUBE_THUMBNAIL_HOST}`,
    `font-src 'self' data:${vercelToolbarFontHosts}`,
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co${supabaseConnectHosts}${devLocalSupabaseHosts}${vercelToolbarConnectHosts}${sentryConnectHosts}${GA4_BEACON_HOSTS} https://www.googletagmanager.com ${META_PIXEL_HOSTS}`,
    // GTM's Preview / Tag Assistant debug badge is an iframe from the first host; the
    // YouTube hosts serve the player frame of a trip's video (card #757).
    `frame-src 'self'${vercelToolbarHost}${turnstileHost} https://www.googletagmanager.com ${YOUTUBE_FRAME_HOSTS}`,
    // The HEIC-to-JPEG converter (heic2any) runs in a blob: Web Worker.
    // Without this, worker-src falls back to script-src, which has no blob:.
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
