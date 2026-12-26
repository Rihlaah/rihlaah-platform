import 'server-only';

import { HAJJ_PUBLIC_HOST_HEADER } from '@/lib/services/hajj/public-season-service';
import {
  bookingBaseUrlFor,
  hajjPublicBasePath,
  isBookingHostFor,
} from '@/lib/utils/booking-domain-utils';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';

// Card #683: absolute links for the Hajj mail and alert. A request header can only pick a shared
// booking host or the organisation's own custom domain (card #807); anything else falls back to
// the app URL, so a forged Host header can never put a foreign link in a mail.

const LOCAL_FALLBACK_SITE_URL = 'http://localhost:3000';

export interface HajjMailLinks {
  /** Landing page of the season, e.g. https://celebrityhajj.nl/hadj/<org>/hadj-2027 */
  seasonUrl: string;
  /** Same page as an in-app path (for the alert). */
  dashboardPath: string;
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || LOCAL_FALLBACK_SITE_URL).replace(/\/+$/, '');
}

function hostOfOrigin(origin: string | null): string | null {
  if (!origin) {
    return null;
  }
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

function knownPublicHost(headers: Headers, orgSlug: string): string | null {
  const candidates = [
    headers.get(HAJJ_PUBLIC_HOST_HEADER),
    hostOfOrigin(headers.get('origin')),
    headers.get('host'),
  ];
  return candidates.find((host) => isBookingHostFor(host, orgSlug)) ?? null;
}

/** The absolute season page on the host of the request (a host we serve), else on the app URL. */
export function hajjSeasonPageUrl(input: {
  headers: Headers;
  orgSlug: string;
  seasonSlug: string;
}): string {
  const publicHost = knownPublicHost(input.headers, input.orgSlug);
  const origin = (publicHost && bookingBaseUrlFor(publicHost)) || siteUrl();
  const basePath = hajjPublicBasePath({
    orgSlug: input.orgSlug,
    seasonSlug: input.seasonSlug,
    requestHosts: [publicHost],
  });
  return `${origin}${basePath}`;
}

export function buildHajjMailLinks(input: {
  headers: Headers;
  orgSlug: string;
  seasonSlug: string;
  registrationId: string;
}): HajjMailLinks {
  return {
    seasonUrl: hajjSeasonPageUrl(input),
    dashboardPath: hajjRegistrationDashboardPath(input.registrationId),
  };
}
