// Transparent booking-domain mapping (card #111). The booking hosts
// (book.rihlaah.com, staging.book.rihlaah.com, test.book.rihlaah.com) are
// derived from the app hosts by swapping the "app" label for "book", so no
// per-environment configuration is needed anywhere.
//
// Card #184 adds a second family: an organization can serve the same flow from
// a domain it owns (product.celebrityhajj.nl). Those cannot be derived from
// anything, so they are registered explicitly — see BOOKING_CUSTOM_DOMAINS.

const BOOKING_APEX_HOST = 'book.rihlaah.com';
const APP_APEX_HOST = 'app.rihlaah.com';
const LOCAL_BOOKING_HOST = 'book.localhost';

// Only the API namespaces the public booking flow needs. Anything else under
// /api falls through to the app-host redirect, where the middleware auth
// gates apply — the booking host must not widen API exposure.
const SERVE_AS_IS_PREFIXES = [
  '/booking',
  '/pay',
  '/api/booking',
  '/api/public',
  '/api/health',
  '/_next',
];
const SERVE_AS_IS_PATHS = ['/favicon.ico'];
const ORG_TRIP_PATH = /^\/([^/]+)\/([^/]+)\/?$/;

export type BookingHostAction =
  | { kind: 'serve' }
  | { kind: 'rewrite'; path: string }
  | { kind: 'redirect'; path: string }
  | { kind: 'app-host' };

function hostnameOf(host: string): string {
  return host.split(':')[0].toLowerCase();
}

// Custom booking domains, as "<host>=<orgSlug>" pairs:
//   BOOKING_CUSTOM_DOMAINS="product.demotravel.nl=umrah-travel,product.celebrityhajj.nl=celebrityhajj"
// Adding an organization is one environment-variable entry and a DNS record on
// their side; no code change. Read through a cache keyed on the raw value so
// tests can vary it between cases without reaching into module state.
let parsedCustomDomains: { raw: string; hosts: Map<string, string> } | null = null;

function customBookingDomains(): Map<string, string> {
  const raw = process.env.BOOKING_CUSTOM_DOMAINS ?? '';

  if (parsedCustomDomains?.raw !== raw) {
    parsedCustomDomains = { raw, hosts: parseCustomBookingDomains(raw) };
  }

  return parsedCustomDomains.hosts;
}

function parseCustomBookingDomains(raw: string): Map<string, string> {
  const hosts = new Map<string, string>();

  for (const entry of raw.split(',')) {
    const [host, orgSlug] = entry.split('=').map((part) => part.trim());

    if (host && orgSlug) {
      hosts.set(host.toLowerCase(), orgSlug);
    }
  }

  return hosts;
}

// The organization a registered custom booking domain belongs to, or null when
// the host is not a custom domain.
export function customBookingDomainOrg(host: string | null): string | null {
  if (!host) {
    return null;
  }

  return customBookingDomains().get(hostnameOf(host)) ?? null;
}

export function isBookingHost(host: string | null): boolean {
  if (!host) {
    return false;
  }
  const hostname = hostnameOf(host);

  return (
    hostname === BOOKING_APEX_HOST ||
    hostname.endsWith(`.${BOOKING_APEX_HOST}`) ||
    hostname === LOCAL_BOOKING_HOST ||
    customBookingDomains().has(hostname)
  );
}

export function appHostnameFor(bookingHost: string): string {
  const hostname = hostnameOf(bookingHost);

  if (hostname === LOCAL_BOOKING_HOST) {
    return 'localhost';
  }
  if (hostname.endsWith(BOOKING_APEX_HOST)) {
    return hostname.slice(0, -BOOKING_APEX_HOST.length) + APP_APEX_HOST;
  }

  return APP_APEX_HOST;
}

// Only ever returns a booking origin we recognize, or null: one of our own
// booking hosts, or a domain registered in BOOKING_CUSTOM_DOMAINS. The host
// header can pick the environment, never an arbitrary return-URL target — this
// is what the Stripe success/cancel URLs are built from, so a custom domain
// that is not registered must keep falling through to NEXT_PUBLIC_APP_URL.
export function bookingBaseUrlFor(host: string | null): string | null {
  if (!host || !isBookingHost(host)) {
    return null;
  }
  const hostname = hostnameOf(host);

  if (hostname === LOCAL_BOOKING_HOST) {
    return `http://${host.toLowerCase()}`;
  }

  return `https://${hostname}`;
}

export function bookingOriginFor(appOrigin: string): string | null {
  const url = new URL(appOrigin);
  const isAppHost = url.hostname === APP_APEX_HOST || url.hostname.endsWith(`.${APP_APEX_HOST}`);

  if (!isAppHost) {
    return null;
  }

  const bookingHost = url.hostname.slice(0, -APP_APEX_HOST.length) + BOOKING_APEX_HOST;

  return `${url.protocol}//${bookingHost}`;
}

export function buildBookingUrl(appOrigin: string, orgSlug: string, tripSlug: string): string {
  const bookingOrigin = bookingOriginFor(appOrigin);

  if (bookingOrigin) {
    return `${bookingOrigin}/${orgSlug}/${tripSlug}`;
  }

  return `${appOrigin}/book/${orgSlug}/${tripSlug}`;
}

export function bookingHostAction(pathname: string): BookingHostAction {
  if (servesAsIs(pathname)) {
    return { kind: 'serve' };
  }
  if (pathname === '/book' || pathname.startsWith('/book/')) {
    return { kind: 'redirect', path: pathname.slice('/book'.length) || '/' };
  }

  const orgTrip = pathname.match(ORG_TRIP_PATH);
  if (orgTrip) {
    return { kind: 'rewrite', path: `/book/${orgTrip[1]}/${orgTrip[2]}` };
  }

  return { kind: 'app-host' };
}

function servesAsIs(pathname: string): boolean {
  return (
    SERVE_AS_IS_PATHS.includes(pathname) ||
    SERVE_AS_IS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}
