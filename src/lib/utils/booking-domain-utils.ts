// Transparent booking-domain mapping (card #111). The booking hosts
// (book.rihlaah.com, staging.book.rihlaah.com, test.book.rihlaah.com) are
// derived from the app hosts by swapping the "app" label for "book", so no
// per-environment configuration is needed anywhere.
//
// Card #184 adds a second family: an organization can serve the same flow from
// a domain it owns (product.celebrityhajj.nl). Those cannot be derived from
// anything, so they are registered explicitly: on the site row in the database
// (card #807), with BOOKING_CUSTOM_DOMAINS as the fallback.

const BOOKING_APEX_HOST = 'book.rihlaah.com';
const APP_APEX_HOST = 'app.rihlaah.com';
const LOCAL_BOOKING_HOST = 'book.localhost';
const OWN_DOMAINS = ['rihlaah.com', 'vercel.app'];
const IPV4_ADDRESS = /^\d{1,3}(\.\d{1,3}){3}$/;
const LOCAL_SUFFIXES = /\.(localhost|internal)$/;

// Only the API namespaces the public booking flow needs. Anything else under
// /api is answered as not-found — the booking host must not widen API
// exposure, and must not hand out the app hostname either.
const SERVE_AS_IS_PREFIXES = [
  '/booking',
  '/pay',
  '/api/booking',
  '/api/public',
  '/api/health',
  // Card #756: the site API, called server-to-server with a site key.
  '/api/sites',
  '/_next',
];
const SERVE_AS_IS_PATHS = ['/favicon.ico'];
// Card #683: the public Hajj pages. On a shared booking host the path is the
// real one (/hadj/<org>/<season>/...); on a custom domain the organization is
// implied by the host, so the public path is /hadj/<season>/....
const HAJJ_PREFIX = '/hadj';
const HAJJ_SEGMENTS_PATH = /^\/hadj\/([^/]+)(\/.*)?$/;
const ORG_TRIP_PATH = /^\/([^/]+)\/([^/]+)\/?$/;
const TRIP_PATH = /^\/([^/]+)\/?$/;
// Card #193: the post-payment result pages are org-scoped on the shared
// booking hosts (book.rihlaah.com/{orgSlug}/booking/success) so each
// organization can get its own layout later. On a custom domain the
// organization is implied by the host, so the bare /booking/... form stays
// canonical there. Card #309 adds the processor-neutral return page Mollie
// sends the customer back to.
const ORG_BOOKING_RESULT_PATH = /^\/([^/]+)\/booking\/(success|cancel|return)\/?$/;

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
//   BOOKING_CUSTOM_DOMAINS="product.demotravel.nl=demo-travel,product.celebrityhajj.nl=celebrityhajj"
// The environment fallback of the database list. Read through a cache keyed on the raw value so
// tests can vary it between cases without reaching into module state.
let parsedCustomDomains: { raw: string; hosts: Map<string, string> } | null = null;

// Card #807: the domains kept on the site rows in the database. This module is
// client-importable, so it never reads them itself: the server-only loader
// (booking-domain-loader.ts) hands them in before a server entry point asks.
let databaseDomains: ReadonlyMap<string, string> = new Map();

export function setDatabaseBookingDomains(domains: ReadonlyMap<string, string>): void {
  databaseDomains = domains;
}

// Database entries come first, so the reverse lookup prefers them, and they win
// over an environment entry for the same host.
function customBookingDomains(): Map<string, string> {
  const hosts = new Map(databaseDomains);

  for (const [host, orgSlug] of environmentBookingDomains()) {
    if (!hosts.has(host)) {
      hosts.set(host, orgSlug);
    }
  }

  return hosts;
}

function environmentBookingDomains(): Map<string, string> {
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

// The custom booking domain registered for an organization slug (the reverse of
// customBookingDomainOrg), or null when the organization has none. Card #683.
export function customBookingDomainHostFor(orgSlug: string): string | null {
  for (const [host, slug] of customBookingDomains()) {
    if (slug === orgSlug) {
      return host;
    }
  }

  return null;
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

// The hosts this deployment answers on by itself: rihlaah.com and its subdomains (no client
// domain can be one of those), Vercel previews, the configured site addresses, and hosts that
// can never be a client's domain (localhost, an IP address, a name without a dot).
export function isOwnHost(host: string | null): boolean {
  if (!host) {
    return true;
  }
  const hostname = hostnameOf(host);

  return (
    OWN_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`)) ||
    isLocalHostname(hostname) ||
    configuredSiteHostnames().includes(hostname)
  );
}

function isLocalHostname(hostname: string): boolean {
  return !hostname.includes('.') || IPV4_ADDRESS.test(hostname) || LOCAL_SUFFIXES.test(hostname);
}

function configuredSiteHostnames(): string[] {
  return [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]
    .filter((url): url is string => !!url && URL.canParse(url))
    .map((url) => new URL(url).hostname);
}

export function isBookingHost(host: string | null): boolean {
  return isSharedBookingHost(host) || (!!host && customBookingDomains().has(hostnameOf(host)));
}

// A shared booking host serves every organization; a custom domain only its own.
export function isBookingHostFor(host: string | null, orgSlug: string | null): boolean {
  return isSharedBookingHost(host) || (!!orgSlug && customBookingDomainOrg(host) === orgSlug);
}

// Only ever returns a booking origin we recognize, or null: one of our own
// booking hosts, or a registered custom domain. The host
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
  const base = isBookingHostFor(host, orgSlug) ? bookingBaseUrlFor(host) : null;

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
  page: 'success' | 'cancel' | 'return';
}): string {
  const barePath = `/booking/${input.page}`;

  if (!input.orgSlug || !isSharedBookingHost(input.host)) {
    return barePath;
  }

  return `/${encodeURIComponent(input.orgSlug)}${barePath}`;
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
  if (isHajjPath(pathname)) {
    return hajjHostAction(pathname, customBookingDomainOrg(host ?? null));
  }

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

  const orgResult = pathname.match(ORG_BOOKING_RESULT_PATH);
  if (orgResult) {
    return { kind: 'rewrite', path: `/booking/${orgResult[2]}` };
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

function isHajjPath(pathname: string): boolean {
  return pathname === HAJJ_PREFIX || pathname.startsWith(`${HAJJ_PREFIX}/`);
}

// Shared booking hosts serve /hadj/** as it is. On a custom domain
// /hadj/<season>/** is rewritten onto /hadj/<org>/<season>/**; the long form
// with the domain's own org slug redirects onto the short one, any other
// shape has nothing to show.
function hajjHostAction(pathname: string, customOrg: string | null): BookingHostAction {
  if (customOrg === null) {
    return { kind: 'serve' };
  }

  const segments = pathname.match(HAJJ_SEGMENTS_PATH);
  if (!segments) {
    return { kind: 'not-found' };
  }

  const [, first, rest = ''] = segments;
  if (first === customOrg && rest.length > 1) {
    return { kind: 'redirect', path: `${HAJJ_PREFIX}${rest}` };
  }

  return { kind: 'rewrite', path: `${HAJJ_PREFIX}/${customOrg}/${first}${rest}` };
}

export interface HajjBasePathInput {
  orgSlug: string;
  seasonSlug: string;
  // Every host name the visitor may be on: the Host header, and the
  // x-rihlaah-public-host header a partner proxy (celebrityhajj.nl) sets.
  requestHosts: Array<string | null | undefined>;
}

// The public base path of a season (no trailing slash), used for EVERY internal
// link of the Hajj pages. A registered custom domain of this
// organization (also behind a proxy that reports it) gets the short form.
export function hajjPublicBasePath(input: HajjBasePathInput): string {
  const onOwnDomain = input.requestHosts.some(
    (host) => customBookingDomainOrg(host ?? null) === input.orgSlug,
  );
  const season = encodeURIComponent(input.seasonSlug);

  return onOwnDomain
    ? `${HAJJ_PREFIX}/${season}`
    : `${HAJJ_PREFIX}/${encodeURIComponent(input.orgSlug)}/${season}`;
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
