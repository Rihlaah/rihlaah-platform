// not-found.tsx receives no route params. The proxy forwards the organization
// slug of a /book/<org>/<trip> request in this header, so an unknown trip slug
// is answered inside the organization's own branding (card #431). A React
// cache() record written by the page does not reach the not-found render in
// production, hence the request itself carries the context.
export const BOOKING_ORG_SLUG_HEADER = 'x-booking-org-slug';

const BOOKING_PATH_PATTERN = /^\/book\/([^/]+)\/[^/]+\/?$/;
// Card #683: /hadj/<org>/<season>[/...] (the rewritten form on a custom domain).
const HAJJ_PATH_PATTERN = /^\/hadj\/([^/]+)\/[^/]+(?:\/.*)?$/;

export function bookingOrgSlugFromPath(pathname: string): string | null {
  const match = pathname.match(BOOKING_PATH_PATTERN) ?? pathname.match(HAJJ_PATH_PATTERN);
  return match ? safeDecode(match[1]) : null;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
