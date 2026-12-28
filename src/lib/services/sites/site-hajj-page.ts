import {
  buildHajjMailLinks,
  type HajjMailLinks,
} from '@/lib/services/hajj-registration/public-links';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import { siteHajjBaseUrlSchema } from '@/lib/validations/sites-v1-hajj.schema';

import { resolveSiteReturnBase } from './site-return-url';

import type { PublicHajjApiSeason } from '@/lib/services/hajj-registration/public-season-gate';

// Card #756: where a Hajj season lives on the client site. `base_url` is the absolute URL of the
// season page on the site; its origin must be one of the site's base_urls (same rules as the
// checkout return base). Without it the page path is the neutral `/hadj/<seasonSlug>` and the
// mail links keep pointing at the platform's own season page.

export interface SiteHajjPage {
  /** Path prefix of the season page on the site, without a trailing slash ('' at the root). */
  basePath: string;
  /** Absolute season page URL on the site, or null when the site sent no base_url. */
  seasonUrl: string | null;
}

const HAJJ_PATH_PREFIX = '/hadj';

function neutralPage(seasonSlug: string): SiteHajjPage {
  return { basePath: `${HAJJ_PATH_PREFIX}/${encodeURIComponent(seasonSlug)}`, seasonUrl: null };
}

/** The page of the season, or null when `rawBaseUrl` is not an allowed URL of the site. */
export function resolveSiteHajjPage(input: {
  rawBaseUrl: string | null | undefined;
  baseUrls: string[];
  seasonSlug: string;
}): SiteHajjPage | null {
  if (input.rawBaseUrl === null || input.rawBaseUrl === undefined) {
    return neutralPage(input.seasonSlug);
  }
  const seasonUrl = resolveSiteReturnBase(input.rawBaseUrl, input.baseUrls);
  if (!seasonUrl) {
    return null;
  }
  const { pathname } = new URL(seasonUrl);
  return { basePath: pathname === '/' ? '' : pathname, seasonUrl };
}

export const SITE_BASE_URL_REFUSED = [
  {
    path: 'base_url',
    message: 'Must be an https URL of this site (base_urls) without query or fragment',
  },
];

/** The season page a write request names in `base_url` (null = refused), and the rest of its body. */
export function siteHajjPageOfBody(input: {
  body: unknown;
  baseUrls: string[];
  seasonSlug: string;
}): { page: SiteHajjPage | null; rest: unknown } {
  const { body, baseUrls, seasonSlug } = input;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { page: neutralPage(seasonSlug), rest: body };
  }
  const { base_url: baseUrl, ...rest } = body as Record<string, unknown>;
  const rawBaseUrl = siteHajjBaseUrlSchema.safeParse(baseUrl);
  const page = rawBaseUrl.success
    ? resolveSiteHajjPage({ rawBaseUrl: rawBaseUrl.data, baseUrls, seasonSlug })
    : null;
  return { page, rest };
}

/** The links of the confirmation mail: the site's season page, else the platform's (as today). */
export function siteHajjMailLinks(
  page: SiteHajjPage,
  gate: PublicHajjApiSeason,
  registrationId: string,
): HajjMailLinks {
  if (page.seasonUrl) {
    return {
      seasonUrl: page.seasonUrl,
      dashboardPath: hajjRegistrationDashboardPath(registrationId),
    };
  }
  return buildHajjMailLinks({
    headers: new Headers(),
    orgSlug: gate.organization.slug,
    seasonSlug: gate.season.slug,
    registrationId,
  });
}
