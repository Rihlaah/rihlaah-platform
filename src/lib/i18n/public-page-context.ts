import { bookingOrgSlugFromPath } from '@/lib/services/booking/booking-org-slug-header';
import { bookingHostAction, isBookingHost } from '@/lib/utils/booking-domain-utils';
import { isUuid } from '@/lib/utils/uuid';

// Card #703: which organisation a public page belongs to, known from the URL
// alone. src/proxy.ts sets (or removes) this header on every request, the same
// way it forwards the booking org slug (card #431), so the request locale can
// apply the custom-template rule and the organisation's default language
// before the page renders. A browser cannot inject it: the proxy overwrites it.

export const PUBLIC_PAGE_CONTEXT_HEADER = 'x-rihlaah-public-page';

export type PublicPageContext =
  | { kind: 'booking-page'; organizationSlug: string }
  | { kind: 'hajj-page'; organizationSlug: string }
  | { kind: 'booking-result'; bookingId: string }
  | { kind: 'payment-page'; paymentId: string };

const HAJJ_PREFIX = '/hadj/';
const BOOKING_RESULT_PATHS = new Set(['/booking/success', '/booking/cancel', '/booking/return']);
const PAY_PAGE_PATH = /^\/pay\/([^/]+)$/;
const BOOKING_API_PATH = /^\/api\/booking\/([^/]+)\/(?:checkout|payment-method)$/;

function withoutTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
}

function bookingResultContext(searchParams: URLSearchParams): PublicPageContext | null {
  const bookingId = searchParams.get('booking_id') || searchParams.get('booking');
  return isUuid(bookingId) ? { kind: 'booking-result', bookingId } : null;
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

export function publicPageContextOf(
  pathname: string,
  searchParams: URLSearchParams,
): PublicPageContext | null {
  const trimmedPath = withoutTrailingSlash(pathname);
  if (BOOKING_RESULT_PATHS.has(trimmedPath)) {
    return bookingResultContext(searchParams);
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

export function parsePublicPageContext(value: string | null): PublicPageContext | null {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as Record<string, unknown> | null;
    if (parsed && (isSlugContext(parsed) || isBookingContext(parsed) || isPaymentContext(parsed))) {
      return parsed as unknown as PublicPageContext;
    }
  } catch {
    // A broken value is no context.
  }
  return null;
}
