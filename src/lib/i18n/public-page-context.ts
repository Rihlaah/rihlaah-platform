import {
  PRIVATE_LINK_PARAM,
  privateLinkTokenOf,
  type ReadCookie,
} from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';
import { bookingOrgSlugFromPath } from '@/lib/services/booking/booking-org-slug-header';
import { bookingHostAction, isBookingHost } from '@/lib/utils/booking-domain-utils';
import { isUuid } from '@/lib/utils/uuid';

// Card #703: which organisation a public page belongs to, known from the URL
// (and, for the page behind a mailed link, the cookie its URL names).
// src/proxy.ts sets (or removes) this header on every request, the same way it
// forwards the booking org slug (card #431), so the request locale can
// apply the custom-template rule and the organisation's default language
// before the page renders. A browser cannot inject it: the proxy overwrites it.

export const PUBLIC_PAGE_CONTEXT_HEADER = 'x-rihlaah-public-page';

export type PublicPageContext =
  | { kind: 'booking-page'; organizationSlug: string }
  | { kind: 'hajj-page'; organizationSlug: string }
  | { kind: 'booking-result'; bookingId: string }
  | { kind: 'payment-page'; paymentId: string }
  // The two token pages of a mailed link: the token names the organisation.
  | { kind: 'completion-page'; token: string }
  | { kind: 'passport-update-page'; token: string };

const HAJJ_PREFIX = '/hadj/';
const BOOKING_RESULT_PATHS = new Set(['/booking/success', '/booking/cancel', '/booking/return']);
const PAY_PAGE_PATH = /^\/pay\/([^/]+)$/;
const BOOKING_API_PATH = /^\/api\/booking\/([^/]+)\/(?:checkout|payment-method)$/;
const UPDATE_PASSPORT_PATH = '/pelgrim/update-passport';
// Completion links hold a UUID, passport-update links 48 hex characters.
const PASSPORT_UPDATE_TOKEN = /^[0-9a-f]{48}$/;

function withoutTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
}

function bookingResultContext(searchParams: URLSearchParams): PublicPageContext | null {
  const bookingId = searchParams.get('booking_id') || searchParams.get('booking');
  return isUuid(bookingId) ? { kind: 'booking-result', bookingId } : null;
}

// The token of this page never stays in its address: `?link=` names the cookie that holds it.
function completionPageContext(
  searchParams: URLSearchParams,
  readCookie: ReadCookie,
): PublicPageContext | null {
  const link = searchParams.get(PRIVATE_LINK_PARAM);
  const token = privateLinkTokenOf(COMPLETE_PROFILE_LINK, link, readCookie);
  return token ? { kind: 'completion-page', token } : null;
}

function passportUpdatePageContext(searchParams: URLSearchParams): PublicPageContext | null {
  const token = searchParams.get('token');
  return token && PASSPORT_UPDATE_TOKEN.test(token)
    ? { kind: 'passport-update-page', token }
    : null;
}

function pathIdContext(
  pathname: string,
  pattern: RegExp,
  build: (id: string) => PublicPageContext,
): PublicPageContext | null {
  const id = pathname.match(pattern)?.[1];
  return isUuid(id) ? build(id) : null;
}

function idInPathContext(pathname: string): PublicPageContext | null {
  return (
    pathIdContext(pathname, PAY_PAGE_PATH, (paymentId) => ({ kind: 'payment-page', paymentId })) ??
    pathIdContext(pathname, BOOKING_API_PATH, (bookingId) => ({
      kind: 'booking-result',
      bookingId,
    }))
  );
}

const NO_COOKIES: ReadCookie = () => undefined;

export function publicPageContextOf(
  pathname: string,
  searchParams: URLSearchParams,
  readCookie: ReadCookie = NO_COOKIES,
): PublicPageContext | null {
  const trimmedPath = withoutTrailingSlash(pathname);
  if (BOOKING_RESULT_PATHS.has(trimmedPath)) {
    return bookingResultContext(searchParams);
  }
  if (trimmedPath === COMPLETE_PROFILE_LINK.path) {
    return completionPageContext(searchParams, readCookie);
  }
  if (trimmedPath === UPDATE_PASSPORT_PATH) {
    return passportUpdatePageContext(searchParams);
  }
  const idContext = idInPathContext(trimmedPath);
  if (idContext) {
    return idContext;
  }
  const organizationSlug = bookingOrgSlugFromPath(pathname);
  if (!organizationSlug) {
    return null;
  }
  const kind = pathname.startsWith(HAJJ_PREFIX) ? 'hajj-page' : 'booking-page';
  return { kind, organizationSlug };
}

// The path a booking host serves a branded URL from (/acme/trip → /book/acme/trip).
function servedPathOf(pathname: string, host: string | null): string | null {
  if (!isBookingHost(host)) {
    return pathname;
  }
  const action = bookingHostAction(pathname, host);
  if (action.kind === 'serve') {
    return pathname;
  }
  return action.kind === 'rewrite' ? action.path : null;
}

/**
 * The page behind an API call, from its Referer. A call such as "create a
 * booking" names no organisation itself; the page that made it does, so a
 * custom-template page gets Dutch answers and a default page its own language.
 * Only the path and query are read, the host just says how to read the path.
 * The profile completion page sends no Referer: its calls name their language
 * themselves (x-app-locale), and that page is never a custom template.
 */
export function publicPageContextOfReferer(
  referer: string | null,
  host: string | null,
): PublicPageContext | null {
  if (!referer) {
    return null;
  }
  try {
    const page = new URL(referer);
    const pathname = servedPathOf(page.pathname, host);
    return pathname ? publicPageContextOf(pathname, page.searchParams) : null;
  } catch {
    return null;
  }
}

export function serializePublicPageContext(context: PublicPageContext): string {
  return JSON.stringify(context);
}

function isSlugContext(value: Record<string, unknown>): boolean {
  const isSlugKind = value.kind === 'booking-page' || value.kind === 'hajj-page';
  return isSlugKind && typeof value.organizationSlug === 'string' && value.organizationSlug !== '';
}

function isBookingContext(value: Record<string, unknown>): boolean {
  return value.kind === 'booking-result' && isUuid(value.bookingId as string | undefined);
}

function isPaymentContext(value: Record<string, unknown>): boolean {
  return value.kind === 'payment-page' && isUuid(value.paymentId as string | undefined);
}

function isTokenContext(value: Record<string, unknown>): boolean {
  if (value.kind === 'completion-page') {
    return isUuid(value.token as string | undefined);
  }
  return (
    value.kind === 'passport-update-page' &&
    typeof value.token === 'string' &&
    PASSPORT_UPDATE_TOKEN.test(value.token)
  );
}

function isKnownContext(value: Record<string, unknown>): boolean {
  return (
    isSlugContext(value) ||
    isBookingContext(value) ||
    isPaymentContext(value) ||
    isTokenContext(value)
  );
}

export function parsePublicPageContext(value: string | null): PublicPageContext | null {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as Record<string, unknown> | null;
    if (parsed && isKnownContext(parsed)) {
      return parsed as unknown as PublicPageContext;
    }
  } catch {
    // A broken value is no context.
  }
  return null;
}
