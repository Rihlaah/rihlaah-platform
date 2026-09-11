/**
 * Browser-tab titles for the public booking / checkout funnel.
 *
 * The funnel is white-labelled: a visitor arrives on a partner host such as
 * product.demotravel.nl and should see the trip they are booking and the
 * organization selling it — not the platform. The root layout's static
 * "Rihlaah" title stays the fallback for pages that cannot resolve either.
 */

const TITLE_SEPARATOR = ' - ';

function cleanTitlePart(part: string | null | undefined): string | null {
  const trimmed = part?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Build "<trip name> - <company name>" for a checkout page.
 *
 * Returns null when neither half is known, which lets a caller hand Next.js an
 * empty metadata object so the root layout title stands instead of a dangling
 * separator or a blank tab.
 */
export function buildBookingPageTitle(
  tripName: string | null | undefined,
  companyName: string | null | undefined,
): string | null {
  const parts = [cleanTitlePart(tripName), cleanTitlePart(companyName)].filter(
    (part): part is string => part !== null,
  );

  return parts.length > 0 ? parts.join(TITLE_SEPARATOR) : null;
}
