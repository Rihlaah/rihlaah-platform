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
// /api is answered as not-found — the booking host must not widen API
// exposure, and must not hand out the app hostname either.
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
const TRIP_PATH = /^\/([^/]+)\/?$/;

export type BookingHostAction =
  | { kind: 'serve' }
  | { kind: 'rewrite'; path: string }
  | { kind: 'redirect'; path: string }
  // Nothing to show and nothing to say: a bare 404. This is the answer on an
  // organization's own domain, where a Rihlaah-branded page would announce us.
  | { kind: 'not-found' }
  // Our own booking hosts answer for themselves, with the branded page.
  | { kind: 'not-found-page' };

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

// The hosts a Server Action on the booking flow may be posted from. Next.js
// rejects an action whose `origin` header does not match the forwarded host it
// sees and answers 500, which is what a booking host costs us: the visitor is
// on book.rihlaah.com or the organization's own domain, while the forwarded
// host is whatever sits in front of this deployment. Naming the booking hosts
// here is the sanctioned escape hatch (`serverActions.allowedOrigins`) — the
// list stays exactly as wide as the domains we already serve the flow from,
// so every other origin keeps being rejected.
export function bookingServerActionOrigins(): string[] {
  return [BOOKING_APEX_HOST, `*.${BOOKING_APEX_HOST}`, ...customBookingDomains().keys()];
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

export function bookingHostAction(pathname: string, host?: string | null): BookingHostAction {
  if (servesAsIs(pathname)) {
    return { kind: 'serve' };
  }

  const customOrg = customBookingDomainOrg(host ?? null);

  return customOrg === null ? bookingApexAction(pathname) : customDomainAction(pathname, customOrg);
}

function bookingApexAction(pathname: string): BookingHostAction {
  if (isBookPath(pathname)) {
    return { kind: 'redirect', path: pathname.slice('/book'.length) || '/' };
  }

  const orgTrip = pathname.match(ORG_TRIP_PATH);
  if (orgTrip) {
    return { kind: 'rewrite', path: `/book/${orgTrip[1]}/${orgTrip[2]}` };
  }

  // Everything else — the root, /login, /dashboard, any non-booking API path —
  // is a dead end here. It used to redirect to the matching app host, which put
  // <env>.app.rihlaah.com in the address bar of anyone who trimmed a booking
  // URL back to its domain. The booking host answers for itself instead.
  return { kind: 'not-found-page' };
}

// On a custom domain the organization is implied by the host, so /<tripSlug> is
// the canonical URL and the longer forms redirect onto it. Two rules matter:
// only the organization that owns the domain may be served from it, and an
// unknown path must not bounce the visitor to our app host — on someone else's
// domain that both leaks our hostname and looks broken.
function customDomainAction(pathname: string, orgSlug: string): BookingHostAction {
  const withoutBook = isBookPath(pathname) ? pathname.slice('/book'.length) || '/' : pathname;

  const orgTrip = withoutBook.match(ORG_TRIP_PATH);
  if (orgTrip) {
    return orgTrip[1] === orgSlug
      ? { kind: 'redirect', path: `/${orgTrip[2]}` }
      : { kind: 'not-found' };
  }

  if (isBookPath(pathname)) {
    return { kind: 'not-found' };
  }

  const trip = pathname.match(TRIP_PATH);

  return trip ? { kind: 'rewrite', path: `/book/${orgSlug}/${trip[1]}` } : { kind: 'not-found' };
}

function isBookPath(pathname: string): boolean {
  return pathname === '/book' || pathname.startsWith('/book/');
}

function servesAsIs(pathname: string): boolean {
  return (
    SERVE_AS_IS_PATHS.includes(pathname) ||
    SERVE_AS_IS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}
