import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';

import { createCookieUserClientFor, resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { getAppLocale } from '@/lib/i18n/server/app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';
import {
  findHajjOrganizationBySlug,
  findHajjOrganizationSettings,
  findHajjSeasonBySlug,
} from '@/lib/repositories/hajj-season-repository';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { loadPublicPackagesOverview } from '@/lib/services/hajj-overview/public-overview';
import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { hajjPublicBasePath } from '@/lib/utils/booking-domain-utils';

import { buildPublicHajjSeasonView } from './build-public-season-view';
import { seasonPrivacyUrl } from './season-privacy-url';

import type { SeasonLanguage } from './season-language';
import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Set by a partner proxy (celebrityhajj.nl) so links stay on its own domain.
export const HAJJ_PUBLIC_HOST_HEADER = 'x-rihlaah-public-host';

async function readBasePath(orgSlug: string, seasonSlug: string): Promise<string> {
  const requestHeaders = await headers();
  await ensureBookingDomainsLoaded();
  return hajjPublicBasePath({
    orgSlug,
    seasonSlug,
    requestHosts: [requestHeaders.get('host'), requestHeaders.get(HAJJ_PUBLIC_HOST_HEADER)],
  });
}

// Only a signed-in organizer of this organization (or an admin acting as it)
// may see a draft season. Any failure counts as "not allowed".
async function isOrganizationStaff(organizationId: string): Promise<boolean> {
  try {
    const sessionClient = await createSupabaseServerClient();
    const {
      data: { user },
    } = await sessionClient.auth.getUser();
    if (!user) {
      return false;
    }
    const userClient = await createCookieUserClientFor(user.id);
    const caller = await resolveOrganizerCaller(userClient, user.id, organizationId);
    return !!caller && caller.organizationId === organizationId && canActAsOrganizer(caller.roles);
  } catch {
    return false;
  }
}

// Card #703: the default texts of the page follow the language of the request. An organization with
// its own Hajj template is always Dutch (the request locale already says so; the view builder
// forces it too).
async function readSeasonLanguage(): Promise<SeasonLanguage> {
  const locale = await getAppLocale();
  return { locale, translate: await translatorFor(locale, 'hajj.public.defaults') };
}

async function loadPublicHajjSeason(
  orgSlug: string,
  seasonSlug: string,
): Promise<PublicHajjSeasonView | null> {
  const organization = await findHajjOrganizationBySlug(orgSlug);
  // Card #756: an organization whose website runs on the site API has no Rihlaah Hajj page; it
  // answers like an unknown season, for staff too (there is no address to preview either).
  if (!organization || (await arePublicPagesOff(organization.id))) {
    return null;
  }
  const [season, settings] = await Promise.all([
    findHajjSeasonBySlug(organization.id, seasonSlug),
    findHajjOrganizationSettings(organization.id),
  ]);
  if (!season || season.status === 'archived') {
    return null;
  }
  const isPreview = season.status === 'draft';
  if (isPreview && !(await isOrganizationStaff(organization.id))) {
    return null;
  }
  return buildPublicHajjSeasonView({
    organization,
    settings,
    season: {
      ...season,
      privacy_url: await seasonPrivacyUrl(organization.id, season.privacy_url),
    },
    basePath: await readBasePath(orgSlug, seasonSlug),
    isPreview,
    language: await readSeasonLanguage(),
    packages: await loadPublicPackagesOverview(season),
  });
}

/**
 * The public view of one Hajj season, or null when the organization is not
 * active / has no Hajj module / its website runs on the site API (card #756) / the season is not
 * published (a draft is only visible to the organization's own staff, flagged `isPreview`).
 * Deduplicated per request with cache(): layout and pages share one read.
 */
export const getPublicHajjSeason = cache(loadPublicHajjSeason);
