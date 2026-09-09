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
// Card #193: the post-payment result pages are org-scoped on the shared
// booking hosts (book.rihlaah.com/{orgSlug}/booking/success) so each
// organization can get its own layout later. On a custom domain the
// organization is implied by the host, so the bare /booking/... form stays
// canonical there.
const ORG_BOOKING_RESULT_PATH = /^\/([^/]+)\/booking\/(success|cancel)\/?$/;

export type BookingHostAction =
  | { kind: 'serve' }
  | { kind: 'rewrite'; path: string; setQuery?: Record<string, string> }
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

// The booking hosts Rihlaah runs itself, shared by every organization:
// book.rihlaah.com, its environment subdomains, and the local stand-in.
export function isSharedBookingHost(host: string | null): boolean {
  if (!host) {
    return false;
  }
  const hostname = hostnameOf(host);

  return (
    hostname === BOOKING_APEX_HOST ||
    hostname.endsWith(`.${BOOKING_APEX_HOST}`) ||
    hostname === LOCAL_BOOKING_HOST
  );
}

export function isBookingHost(host: string | null): boolean {
  return isSharedBookingHost(host) || (!!host && customBookingDomains().has(hostnameOf(host)));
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

// The host the customer's browser is actually on, when it is a booking host
// we recognize. Behind a partner's reverse proxy (their domain proxying to a
// *.book.rihlaah.com target) the Host header names the proxy target, while the
// browser's Origin header still carries the branded domain — so Origin wins.
// Both values are validated through isBookingHost, so a spoofed header can only
// ever select a host we already serve, never an arbitrary return-URL target.
export function bookingHostFromHeaders(origin: string | null, host: string | null): string | null {
  const originHost = hostOfOriginHeader(origin);

  if (originHost && isBookingHost(originHost)) {
    return originHost;
  }

  return host && isBookingHost(host) ? host : null;
}

function hostOfOriginHeader(origin: string | null): string | null {
  if (!origin) {
    return null;
  }

  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

// Base for the Stripe success/cancel URLs (card #193). Custom domains imply
// the organization, the shared booking hosts scope by slug so the result pages
// can grow per-organization layouts; non-booking hosts get null and the caller
// falls back to the app origin.
export function bookingReturnBaseFor(host: string | null, orgSlug: string | null): string | null {
  const base = bookingBaseUrlFor(host);

  if (!base) {
    return null;
  }

  if (customBookingDomainOrg(host)) {
    return base;
  }

  return orgSlug ? `${base}/${encodeURIComponent(orgSlug)}` : base;
}

// Where the booking flow itself sends the customer when there is no payment
// step to return from (cash bookings), relative to the host the browser is on.
// The shared booking hosts scope the result pages by organization; everywhere
// else — an organization's own domain, a partner's proxy in front of one, the
// app host — the bare /booking/... path is the canonical one. Client-safe: it
// only looks at the hostname, never at the custom-domain registry.
export function bookingResultPathFor(input: {
  host: string | null;
  orgSlug: string | null | undefined;
  page: 'success' | 'cancel';
}): string {
  const barePath = `/booking/${input.page}`;

  if (!input.orgSlug || !isSharedBookingHost(input.host)) {
    return barePath;
  }

  return `/${encodeURIComponent(input.orgSlug)}${barePath}`;
}

// Canonical org-scoped path for a result page reached on its bare
// /booking/... form (cash bookings, Stripe sessions created before card
// #193), or null when the request is fine where it is. The `org` marker query
// param is only ever set by the middleware rewrite of an already-scoped URL,
// so its presence means there is nothing to canonicalize — that is what keeps
// the pages' redirect from looping. Custom domains imply the organization and
// keep the bare path; non-booking hosts (the app host) are never redirected.
export function orgScopedBookingResultPath(input: {
  host: string | null;
  orgSlug: string | null;
  page: 'success' | 'cancel';
  params: Record<string, string | string[] | undefined>;
}): string | null {
  if (!input.orgSlug || input.params.org !== undefined) {
    return null;
  }

  if (!isBookingHost(input.host) || customBookingDomainOrg(input.host)) {
    return null;
  }

  const query = queryStringOf(input.params);

  return `/${encodeURIComponent(input.orgSlug)}/booking/${input.page}${query ? `?${query}` : ''}`;
}

function queryStringOf(params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string') {
      query.set(key, value);
    }
  }

  return query.toString();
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

  // The org marker lets the result page tell an org-scoped URL apart from a
  // bare /booking/... one, so its canonicalizing redirect cannot loop.
  const orgResult = pathname.match(ORG_BOOKING_RESULT_PATH);
  if (orgResult) {
    return { kind: 'rewrite', path: `/booking/${orgResult[2]}`, setQuery: { org: orgResult[1] } };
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

  const orgResult = withoutBook.match(ORG_BOOKING_RESULT_PATH);
  if (orgResult) {
    return orgResult[1] === orgSlug
      ? { kind: 'redirect', path: `/booking/${orgResult[2]}` }
      : { kind: 'not-found' };
  }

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
