/**
 * Card #587 (M3): refuse cross-site state-changing API requests that ride on
 * the session cookie. SameSite=Lax already keeps the cookie off most foreign
 * POSTs, but not off same-site siblings (any *.rihlaah.com host) or a
 * `fetch` with a JSON body sent from such a host; this check closes that gap.
 *
 * Pure: the proxy collects the facts, this module decides. Server Actions are
 * page POSTs, not `/api/**`, and keep Next.js' own Origin check.
 */

export const ORIGIN_NOT_ALLOWED = 'ORIGIN_NOT_ALLOWED';

export interface CrossSiteRequestFacts {
  method: string;
  pathname: string;
  /** The `Origin` header, or null when the browser sent none. */
  origin: string | null;
  /** The `Sec-Fetch-Site` header, or null when absent. */
  secFetchSite: string | null;
  /** The host the browser addressed (`x-forwarded-host`, else `host`). */
  requestHost: string | null;
  /** Whether a Supabase session cookie rides on the request. */
  hasSessionCookie: boolean;
}

export type CrossSiteDecision =
  { allowed: true } | { allowed: false; code: typeof ORIGIN_NOT_ALLOWED };

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Authenticated by a shared secret (header), never by the cookie.
const SECRET_PREFIXES = ['/api/internal', '/api/webhooks', '/api/cron'];

// Public, unauthenticated namespaces the booking flow calls, also from custom
// booking domains and the partner demo proxy. Bound to booking/completion
// tokens or harmless without a session, so the cookie is not what authorizes
// them and an Origin rule could only break the flow.
// Card #756: /api/sites is authorised by the site key alone, never a cookie.
const PUBLIC_PREFIXES = ['/api/booking', '/api/public', '/api/health', '/api/sites'];

// Supabase SSR stores the session as `sb-<ref>-auth-token`, chunked into
// `.0`, `.1`, ... when large. The PKCE `-code-verifier` cookie is no session.
const SESSION_COOKIE_PATTERN = /^sb-.+-auth-token(\.\d+)?$/;

const ALLOWED: CrossSiteDecision = { allowed: true };
const REFUSED: CrossSiteDecision = { allowed: false, code: ORIGIN_NOT_ALLOWED };

export function hasSessionCookie(cookieNames: readonly string[]): boolean {
  return cookieNames.some((name) => SESSION_COOKIE_PATTERN.test(name));
}

function isUnderPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

/** Whether the request is one this rule applies to at all. */
export function isCookieAuthenticatedMutation(facts: CrossSiteRequestFacts): boolean {
  if (!facts.hasSessionCookie || !STATE_CHANGING_METHODS.has(facts.method.toUpperCase())) {
    return false;
  }
  if (!isApiPath(facts.pathname)) {
    return false;
  }
  return !isUnderPrefix(facts.pathname, [...SECRET_PREFIXES, ...PUBLIC_PREFIXES]);
}

function hostOfOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.host.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * The host the browser addressed, read the way Next.js reads it for its
 * Server Action Origin check: the first `x-forwarded-host` entry, else `host`.
 */
export function requestHostOf(forwardedHost: string | null, host: string | null): string | null {
  const firstForwarded = forwardedHost?.split(',')[0]?.trim();
  return firstForwarded || host;
}

/** `Origin: null`, an unparsable value or another host is never same-origin. */
export function isSameOrigin(origin: string, requestHost: string | null): boolean {
  const originHost = hostOfOrigin(origin);
  return Boolean(originHost && requestHost && originHost === requestHost.toLowerCase());
}

/**
 * The decision. With an `Origin` header it must name the host the browser
 * addressed. Without one, only an explicit `Sec-Fetch-Site: cross-site` is
 * refused: older browsers and non-browser clients send neither header.
 */
export function decideCrossSiteRequest(facts: CrossSiteRequestFacts): CrossSiteDecision {
  if (!isCookieAuthenticatedMutation(facts)) {
    return ALLOWED;
  }
  if (facts.origin !== null) {
    return isSameOrigin(facts.origin, facts.requestHost) ? ALLOWED : REFUSED;
  }
  return facts.secFetchSite?.toLowerCase() === 'cross-site' ? REFUSED : ALLOWED;
}
