import 'server-only';

import { HAJJ_PUBLIC_HOST_HEADER } from '@/lib/services/hajj/public-season-service';
import { bookingBaseUrlFor, hajjPublicBasePath } from '@/lib/utils/booking-domain-utils';

// Card #683: absolute links for the Hajj e-mails. A request header can only pick a host we already
// serve (a booking host or a registered custom domain); anything else falls back to the app URL,
// so a forged Host header can never put a foreign link in a mail.

// The organiser's registration page (hajjRegistrationDashboardPath) is not built yet: the public Hajj
// page ships first. While this is false, the organisation mail and the in-app alert carry no link to
// it. The dashboard brief sets it to true (or removes it) when the route exists.
export const HAJJ_REGISTRATION_DASHBOARD_AVAILABLE = false;

const LOCAL_FALLBACK_SITE_URL = 'http://localhost:3000';

export interface HajjMailLinks {
  /** Landing page of the season, e.g. https://celebrityhajj.nl/hadj/<org>/hadj-mei-2027 */
  seasonUrl: string;
  /** The organiser's detail page of the registration, on the app host; null while the page is not built. */
  dashboardUrl: string | null;
  /** Same page as an in-app path (for the alert); null while the page is not built. */
  dashboardPath: string | null;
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
  const dashboardPath = hajjRegistrationDashboardLinkPath(input.registrationId);
  return {
    seasonUrl: `${origin}${basePath}`,
    dashboardUrl: dashboardPath ? `${siteUrl()}${dashboardPath}` : null,
    dashboardPath,
  };
}

/** The dashboard path, or null while the page does not exist (so no mail or alert links to a 404). */
export function hajjRegistrationDashboardLinkPath(
  registrationId: string,
  available: boolean = HAJJ_REGISTRATION_DASHBOARD_AVAILABLE,
): string | null {
  return available ? hajjRegistrationDashboardPath(registrationId) : null;
}

export function hajjRegistrationDashboardPath(registrationId: string): string {
  return `/dashboard/organisator/hadj/registraties/${registrationId}`;
}
