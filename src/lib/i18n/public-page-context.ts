import { bookingOrgSlugFromPath } from '@/lib/services/booking/booking-org-slug-header';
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
  | { kind: 'booking-result'; bookingId: string };

const HAJJ_PREFIX = '/hadj/';
const BOOKING_RESULT_PATHS = new Set(['/booking/success', '/booking/cancel']);

function withoutTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
}

function bookingResultContext(searchParams: URLSearchParams): PublicPageContext | null {
  const bookingId = searchParams.get('booking_id') || searchParams.get('booking');
  return isUuid(bookingId) ? { kind: 'booking-result', bookingId } : null;
}

export function publicPageContextOf(
  pathname: string,
  searchParams: URLSearchParams,
): PublicPageContext | null {
  if (BOOKING_RESULT_PATHS.has(withoutTrailingSlash(pathname))) {
    return bookingResultContext(searchParams);
  }
  const organizationSlug = bookingOrgSlugFromPath(pathname);
  if (!organizationSlug) {
    return null;
  }
  const kind = pathname.startsWith(HAJJ_PREFIX) ? 'hajj-page' : 'booking-page';
  return { kind, organizationSlug };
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

export function parsePublicPageContext(value: string | null): PublicPageContext | null {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value) as Record<string, unknown> | null;
    if (parsed && (isSlugContext(parsed) || isBookingContext(parsed))) {
      return parsed as unknown as PublicPageContext;
    }
  } catch {
    // A broken value is no context.
  }
  return null;
}
