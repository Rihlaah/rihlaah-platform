import 'server-only';

import {
  bookingBaseUrlFor,
  bookingOriginFor,
  customBookingDomainHostFor,
  hajjPublicBasePath,
} from '@/lib/utils/booking-domain-utils';

import type { HajjSeasonAddresses } from './hajj-season-types';

// Card #683: the public addresses of a season, for the edit page. The Rihlaah address is on the
// booking host that belongs to this deployment (app.rihlaah.com -> book.rihlaah.com); where no
// such host exists (local) only the path is shown. An organisation with its own booking domain
// (on its site row, or in BOOKING_CUSTOM_DOMAINS) also gets the short address on that domain.

interface AddressInput {
  orgSlug: string;
  seasonSlug: string;
  siteUrl: string | undefined;
}

function bookingOriginOf(siteUrl: string | undefined): string | null {
  if (!siteUrl) {
    return null;
  }
  try {
    return bookingOriginFor(siteUrl);
  } catch {
    return null;
  }
}

/** The season page on the organisation's own booking domain; null when it has none. */
export function hajjOwnDomainSeasonUrl(orgSlug: string, seasonSlug: string): string | null {
  const host = customBookingDomainHostFor(orgSlug);
  const origin = host ? bookingBaseUrlFor(host) : null;
  if (!host || !origin) {
    return null;
  }
  return `${origin}${hajjPublicBasePath({ orgSlug, seasonSlug, requestHosts: [host] })}`;
}

export function buildSeasonAddresses(input: AddressInput): HajjSeasonAddresses {
  const rihlaahPath = hajjPublicBasePath({
    orgSlug: input.orgSlug,
    seasonSlug: input.seasonSlug,
    requestHosts: [],
  });
  const origin = bookingOriginOf(input.siteUrl);
  return {
    rihlaahPath,
    rihlaahUrl: origin ? `${origin}${rihlaahPath}` : null,
    ownUrl: hajjOwnDomainSeasonUrl(input.orgSlug, input.seasonSlug),
  };
}
