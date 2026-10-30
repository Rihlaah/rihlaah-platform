// not-found.tsx receives no route params. The proxy forwards the organization
// slug of a /book/<org>/<trip> request in this header, so an unknown trip slug
// is answered inside the organization's own branding (card #431). A React
// cache() record written by the page does not reach the not-found render in
// production, hence the request itself carries the context.
export const BOOKING_ORG_SLUG_HEADER = 'x-booking-org-slug';

// The ?checkout_template= preview key of a /book/<org>/<trip> request, so the
// not-found page can preview a custom 404 template (card #558). Set only by
// the proxy; a client-sent value is always stripped.
export const BOOKING_TEMPLATE_PREVIEW_HEADER = 'x-booking-template-preview';

const BOOKING_PATH_PATTERN = /^\/book\/([^/]+)\/[^/]+\/?$/;

export function bookingOrgSlugFromPath(pathname: string): string | null {
  const match = pathname.match(BOOKING_PATH_PATTERN);
  return match ? safeDecode(match[1]) : null;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
