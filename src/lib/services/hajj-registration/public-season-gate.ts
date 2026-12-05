import 'server-only';

import {
  findHajjOrganizationBySlug,
  findHajjSeasonBySlug,
  type HajjOrganizationRow,
  type HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import { resolveRegistrationState } from '@/lib/services/hajj/registration-state';

import type { HajjRegistrationState } from '@/lib/types/hajj';

// Card #683: the season behind every public Hajj API route. Only a published season of an active
// organization with the module on exists for the API: a draft preview never accepts data.

const MAX_SLUG_LENGTH = 100;

export interface PublicHajjApiSeason {
  organization: HajjOrganizationRow;
  season: HajjSeasonRow;
  registrationState: HajjRegistrationState;
}

function isPlausibleSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH;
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
  if (!organization) {
    return null;
  }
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
