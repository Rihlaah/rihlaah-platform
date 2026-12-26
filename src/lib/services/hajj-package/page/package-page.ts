import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';

import { getAppLocale } from '@/lib/i18n/server/app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';
import {
  findHajjOrganizationSettings,
  findHajjSeasonBySlug,
} from '@/lib/repositories/hajj-season-repository';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { HAJJ_PUBLIC_HOST_HEADER } from '@/lib/services/hajj/public-season-service';
import { seasonSlugWithoutMonth } from '@/lib/services/hajj/season-slug-without-month';
import { hajjPublicBasePath } from '@/lib/utils/booking-domain-utils';

import { findActivePackageOrganization } from '../package-repository';
import { hajjPackagePagePath } from '../package-request';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #768: what the shell of the personal package page is built from. Unlike the other public Hajj
// pages it exists for every active organization and every season: with the public pages off, the
// module off or the season closed the link's token alone decides what the visitor sees.

async function basePathOf(orgSlug: string, seasonSlug: string): Promise<string> {
  const requestHeaders = await headers();
  await ensureBookingDomainsLoaded();
  return hajjPublicBasePath({
    orgSlug,
    seasonSlug,
    requestHosts: [requestHeaders.get('host'), requestHeaders.get(HAJJ_PUBLIC_HOST_HEADER)],
  });
}

async function findSeason(orgSlug: string, seasonSlug: string) {
  const organization = await findActivePackageOrganization(orgSlug);
  if (!organization) {
    return null;
  }
  const season = await findHajjSeasonBySlug(organization.id, seasonSlug);
  return season ? { organization, season } : null;
}

export async function findHajjPackagePage(
  orgSlug: string,
  seasonSlug: string,
): Promise<PublicHajjSeasonView | null> {
  const found = await findSeason(orgSlug, seasonSlug);
  if (!found) {
    return null;
  }
  const locale = await getAppLocale();
  return buildPublicHajjSeasonView({
    ...found,
    settings: await findHajjOrganizationSettings(found.organization.id),
    basePath: await basePathOf(found.organization.slug, found.season.slug),
    isPreview: false,
    language: { locale, translate: await translatorFor(locale, 'hajj.public.defaults') },
  });
}

/** One read per request: the metadata and the page ask for the same view. */
export const getHajjPackagePage = cache(findHajjPackagePage);

/** The package page of the current season for an old link with the month in it, or null. */
export async function movedHajjPackagePath(
  orgSlug: string,
  seasonSlug: string,
): Promise<string | null> {
  const currentSlug = seasonSlugWithoutMonth(seasonSlug);
  const found = currentSlug ? await findSeason(orgSlug, currentSlug) : null;
  if (!found) {
    return null;
  }
  return hajjPackagePagePath(await basePathOf(found.organization.slug, found.season.slug));
}
