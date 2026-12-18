// Head tags of the public trip page (card #757): a description from the trip itself and a
// canonical link to the page's own URL.

import { buildBookingUrl } from './booking-domain-utils';

const MAX_DESCRIPTION_LENGTH = 160;
const ELLIPSIS = '…';

/** The trip's description as plain text of at most 160 characters, cut at a word. */
export function shortenMetaDescription(description: string | null | undefined): string {
  const plain = (description ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= MAX_DESCRIPTION_LENGTH) {
    return plain;
  }
  const room = plain.slice(0, MAX_DESCRIPTION_LENGTH - ELLIPSIS.length);
  const lastSpace = room.lastIndexOf(' ');
  return `${(lastSpace > 0 ? room.slice(0, lastSpace) : room).trimEnd()}${ELLIPSIS}`;
}

interface CanonicalBookingUrlParams {
  appOrigin: string | null | undefined;
  orgSlug: string;
  tripSlug: string;
}

/**
 * The page's real address on the booking host, from the configured app origin (never from request
 * headers). Null when no usable origin is configured.
 */
export function buildCanonicalBookingUrl(params: CanonicalBookingUrlParams): string | null {
  if (!params.appOrigin) {
    return null;
  }
  try {
    return buildBookingUrl(params.appOrigin, params.orgSlug, params.tripSlug);
  } catch {
    return null;
  }
}
