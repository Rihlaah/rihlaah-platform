import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';
import {
  fetchHajjOrganizationSlug,
  fetchHajjPackageSitePages,
} from '@/lib/repositories/hajj-dashboard-site-repository';
import { hajjSeasonPageUrl } from '@/lib/services/hajj-registration/public-links';

// Card #769: the one place that decides which "pakketgegevens doorgeven" page a mail links to, the
// same way as `completeProfileLink`. An organisation whose website runs on the site API and has its
// own page gets that page; everyone else gets ours. The token opens the registration on both, so
// ours is always a safe answer, also when the website cannot be read.

const SEASON_PLACEHOLDER = '{season}';
const WEB_ADDRESS_PATTERN = /^https?:\/\//i;
const PLATFORM_PAGE_SEGMENT = '/pakket';

function isPageTemplate(value: string): boolean {
  return WEB_ADDRESS_PATTERN.test(value) && value.includes(SEASON_PLACEHOLDER);
}

async function sitePageUrl(organizationId: string, seasonSlug: string): Promise<string | null> {
  try {
    const pages = await fetchHajjPackageSitePages(organizationId);
    const template = pages.find(isPageTemplate);
    return template?.replace(SEASON_PLACEHOLDER, encodeURIComponent(seasonSlug)) ?? null;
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

async function platformPageUrl(organizationId: string, seasonSlug: string): Promise<string> {
  const orgSlug = await fetchHajjOrganizationSlug(organizationId);
  // No request headers: a mail link always points at the app, never at a host a caller chose.
  const seasonUrl = hajjSeasonPageUrl({ headers: new Headers(), orgSlug, seasonSlug });
  return `${seasonUrl}${PLATFORM_PAGE_SEGMENT}`;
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
    (await platformPageUrl(organizationId, seasonSlug));
  return `${pageUrl}?token=${encodeURIComponent(token)}`;
}
