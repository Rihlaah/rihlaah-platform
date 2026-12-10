import 'server-only';

import { HAJJ_PUBLIC_HOST_HEADER } from '@/lib/services/hajj/public-season-service';
import { bookingBaseUrlFor, hajjPublicBasePath } from '@/lib/utils/booking-domain-utils';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';

// Card #683: absolute links for the Hajj e-mails. A request header can only pick a host we already
// serve (a booking host or a registered custom domain); anything else falls back to the app URL,
// so a forged Host header can never put a foreign link in a mail.

const LOCAL_FALLBACK_SITE_URL = 'http://localhost:3000';

export interface HajjMailLinks {
  /** Landing page of the season, e.g. https://celebrityhajj.nl/hadj/<org>/hadj-mei-2027 */
  seasonUrl: string;
  /** The organiser's detail page of the registration, on the app host. */
  dashboardUrl: string;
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

function knownPublicHost(headers: Headers): string | null {
  const candidates = [
    headers.get(HAJJ_PUBLIC_HOST_HEADER),
    hostOfOrigin(headers.get('origin')),
    headers.get('host'),
  ];
  return candidates.find((host) => !!host && !!bookingBaseUrlFor(host)) ?? null;
}

export function buildHajjMailLinks(input: {
  headers: Headers;
  orgSlug: string;
  seasonSlug: string;
  registrationId: string;
}): HajjMailLinks {
  const publicHost = knownPublicHost(input.headers);
  const origin = (publicHost && bookingBaseUrlFor(publicHost)) || siteUrl();
  const basePath = hajjPublicBasePath({
    orgSlug: input.orgSlug,
    seasonSlug: input.seasonSlug,
    requestHosts: [publicHost],
  });
  const dashboardPath = hajjRegistrationDashboardPath(input.registrationId);
  return {
    seasonUrl: `${origin}${basePath}`,
    dashboardUrl: `${siteUrl()}${dashboardPath}`,
    dashboardPath,
  };
}
