import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';
import {
  fetchHajjOrganizationSlug,
  fetchHajjPackageSitePages,
} from '@/lib/repositories/hajj-dashboard-site-repository';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { hajjSeasonPageUrl } from '@/lib/services/hajj-registration/public-links';
import { hajjOwnDomainSeasonUrl } from '@/lib/services/hajj-seasons/hajj-season-addresses';

// Card #769: the one place that decides which "pakketgegevens doorgeven" page a mail links to, the
// same way as `completeProfileLink`. An organisation whose website runs on the site API and has its
// own page gets that page; one with its own booking domain gets ours there, like its booking and
// Hajj pages; everyone else gets ours on the app host. The token opens the registration on all of
// them, so ours is always a safe answer, also when the website cannot be read.

const SEASON_PLACEHOLDER = '{season}';
const WEB_ADDRESS_PATTERN = /^https?:\/\//i;
const PLATFORM_PAGE_SEGMENT = '/pakket';

function isPageTemplate(value: string): boolean {
  return WEB_ADDRESS_PATTERN.test(value) && value.includes(SEASON_PLACEHOLDER);
}

async function sitePageUrl(
  organizationId: string,
  seasonSlug: string,
  addressOf: (template: string) => string = (template) => template,
): Promise<string | null> {
  try {
    const pages = await fetchHajjPackageSitePages(organizationId);
    const template = pages.find(isPageTemplate);
    return template
      ? addressOf(template).replace(SEASON_PLACEHOLDER, encodeURIComponent(seasonSlug))
      : null;
  } catch (error: unknown) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'hajj.package-link.site-unreadable',
      title: 'Hajj package page of a client website unreadable, mail links to the platform',
      message: error instanceof Error ? error.message : undefined,
      organizationId,
    });
    return null;
  }
}

async function platformSeasonUrl(organizationId: string, seasonSlug: string): Promise<string> {
  const orgSlug = await fetchHajjOrganizationSlug(organizationId);
  await ensureBookingDomainsLoaded();
  // No request headers: a mail link points at a host from our own configuration (the organisation's
  // registered domain, else the app), never at a host a caller chose.
  const seasonUrl =
    hajjOwnDomainSeasonUrl(orgSlug, seasonSlug) ??
    hajjSeasonPageUrl({ headers: new Headers(), orgSlug, seasonSlug });
  return seasonUrl;
}

export interface HajjPackageLinkInput {
  organizationId: string;
  seasonSlug: string;
  token: string;
}

export async function hajjPackageLink({
  organizationId,
  seasonSlug,
  token,
}: HajjPackageLinkInput): Promise<string> {
  const pageUrl =
    (await sitePageUrl(organizationId, seasonSlug)) ??
    `${await platformSeasonUrl(organizationId, seasonSlug)}${PLATFORM_PAGE_SEGMENT}`;
  return `${pageUrl}?token=${encodeURIComponent(token)}`;
}

/** The package page of a client website stands under its season page: /hadj/{season}/pakket. */
function seasonPageOf(template: string): string {
  return template.slice(0, template.indexOf(SEASON_PLACEHOLDER) + SEASON_PLACEHOLDER.length);
}

/** Card #764: the public page of a season, on the website that shows it. */
export async function hajjSeasonLink({
  organizationId,
  seasonSlug,
}: Omit<HajjPackageLinkInput, 'token'>): Promise<string> {
  return (
    (await sitePageUrl(organizationId, seasonSlug, seasonPageOf)) ??
    (await platformSeasonUrl(organizationId, seasonSlug))
  );
}
