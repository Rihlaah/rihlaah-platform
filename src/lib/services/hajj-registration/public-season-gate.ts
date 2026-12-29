import 'server-only';

import {
  findHajjOrganizationById,
  findHajjOrganizationBySlug,
  findHajjSeasonBySlug,
  type HajjOrganizationRow,
  type HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import { resolveRegistrationState } from '@/lib/services/hajj/registration-state';
import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';

import type { HajjRegistrationState } from '@/lib/types/hajj';

// Card #683: the season behind every public Hajj API route. Only a published season of an active
// organization with the module on exists for the API: a draft preview never accepts data.
// Card #756: `loadPublishedHajjSeason` is the gate of the public routes (by organization slug)
// only; the site API has its own gate by organization id and is never refused by the public-pages
// rule.

const MAX_SLUG_LENGTH = 100;

export interface PublicHajjApiSeason {
  organization: HajjOrganizationRow;
  season: HajjSeasonRow;
  registrationState: HajjRegistrationState;
}

function isPlausibleSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH;
}

async function publishedSeasonOf(
  organization: HajjOrganizationRow,
  seasonSlug: string,
  now: Date,
): Promise<PublicHajjApiSeason | null> {
  const season = await findHajjSeasonBySlug(organization.id, seasonSlug);
  if (!season || season.status !== 'published') {
    return null;
  }
  const registrationState = resolveRegistrationState(
    {
      registrationOpensAt: season.registration_opens_at,
      registrationClosesAt: season.registration_closes_at,
    },
    now,
  );
  return { organization, season, registrationState };
}

export async function loadPublishedHajjSeason(
  orgSlug: string,
  seasonSlug: string,
  now: Date = new Date(),
): Promise<PublicHajjApiSeason | null> {
  if (!isPlausibleSlug(orgSlug) || !isPlausibleSlug(seasonSlug)) {
    return null;
  }
  const organization = await findHajjOrganizationBySlug(orgSlug);
  // Card #756: an organization whose website runs on the site API has no public Hajj API; it
  // answers like an unknown season. The site API reads its season by id instead (below).
  if (!organization || (await arePublicPagesOff(organization.id))) {
    return null;
  }
  return publishedSeasonOf(organization, seasonSlug, now);
}

/**
 * Card #756: the same gate for the site API. The organization is the one of the site key (by
 * id); an organization slug is never resolved here.
 */
export async function loadPublishedHajjSeasonOfOrganization(
  organizationId: string,
  seasonSlug: string,
  now: Date = new Date(),
): Promise<PublicHajjApiSeason | null> {
  if (!isPlausibleSlug(seasonSlug)) {
    return null;
  }
  const organization = await findHajjOrganizationById(organizationId);
  return organization ? publishedSeasonOf(organization, seasonSlug, now) : null;
}
