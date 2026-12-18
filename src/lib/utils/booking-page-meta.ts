// Head tags of the public trip page (card #757): a description from the trip itself and a
// canonical link to the page's own URL.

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
  host: string | null;
  orgSlug: string;
  tripSlug: string;
}

/** "https://<host>/book/<org>/<trip>" (http on localhost); null when the request names no host. */
export function buildCanonicalBookingUrl(params: CanonicalBookingUrlParams): string | null {
  if (!params.host) {
    return null;
  }
  const protocol = /^(localhost|127\.0\.0\.1)(:|$)/.test(params.host) ? 'http' : 'https';
  const path = `/book/${encodeURIComponent(params.orgSlug)}/${encodeURIComponent(params.tripSlug)}`;
  return `${protocol}://${params.host}${path}`;
}
