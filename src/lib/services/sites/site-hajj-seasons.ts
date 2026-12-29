import 'server-only';

import {
  findHajjOrganizationById,
  findHajjOrganizationSettings,
  findPublishedHajjSeasons,
  type HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import { resolveRegistrationState } from '@/lib/services/hajj/registration-state';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { rendersCustomHajjTemplate } from '@/lib/utils/checkout-templates';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { siteHajjSeasonSummarySchema } from '@/lib/validations/sites-v1-hajj-response.schema';
import type { z } from 'zod';

// Card #756: GET /hajj/seasons. The published seasons of the key's organization, with the label
// the season page shows (Dutch for an organization with its own Hajj template). Null when the
// organization has no Hajj module (the route answers 404).

type SiteHajjSeasonSummary = z.input<typeof siteHajjSeasonSummarySchema>;

export function toSiteHajjSeasonSummary(
  season: HajjSeasonRow,
  input: { locale: EnabledLocale; now: Date },
): SiteHajjSeasonSummary {
  return {
    slug: season.slug,
    label: seasonDisplayLabel(season.label, season.expected_start_date, input.locale),
    hijri_year: season.hijri_year,
    expected_start_date: season.expected_start_date,
    expected_end_date: season.expected_end_date,
    registration_opens_at: season.registration_opens_at,
    registration_closes_at: season.registration_closes_at,
    registration_state: resolveRegistrationState(
      {
        registrationOpensAt: season.registration_opens_at,
        registrationClosesAt: season.registration_closes_at,
      },
      input.now,
    ),
  };
}

async function labelLocaleOf(
  organizationId: string,
  locale: EnabledLocale,
): Promise<EnabledLocale> {
  const settings = await findHajjOrganizationSettings(organizationId);
  return rendersCustomHajjTemplate(settings?.checkout_template ?? null) ? 'nl' : locale;
}

export async function listSiteHajjSeasons(input: {
  organizationId: string;
  locale: EnabledLocale;
  now?: Date;
}): Promise<SiteHajjSeasonSummary[] | null> {
  const organization = await findHajjOrganizationById(input.organizationId);
  if (!organization) {
    return null;
  }
  const [seasons, locale] = await Promise.all([
    findPublishedHajjSeasons(organization.id),
    labelLocaleOf(organization.id, input.locale),
  ]);
  const now = input.now ?? new Date();
  return seasons.map((season) => toSiteHajjSeasonSummary(season, { locale, now }));
}
