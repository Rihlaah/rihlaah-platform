import { formatDutchDateRange } from './hajj-season-dates';
import { resolveRegistrationState } from './registration-state';
import {
  interpolateContent,
  mergeSeasonContent,
  resolveDefaultSteps,
} from './resolve-season-content';
import { buildSeasonTextVariables } from './season-text-interpolation';

import type {
  HajjOrganizationRow,
  HajjOrganizationSettingsRow,
  HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import type {
  PublicHajjOrganization,
  PublicHajjSeason,
  PublicHajjSeasonView,
} from '@/lib/types/hajj';

export interface PublicSeasonViewInput {
  organization: HajjOrganizationRow;
  settings: HajjOrganizationSettingsRow | null;
  season: HajjSeasonRow;
  basePath: string;
  isPreview: boolean;
  now?: Date;
}

function toPublicOrganization(
  organization: HajjOrganizationRow,
  settings: HajjOrganizationSettingsRow | null,
): PublicHajjOrganization {
  return {
    name: organization.company_name ?? organization.slug,
    slug: organization.slug,
    email: organization.email,
    phone: organization.phone,
    checkoutTemplate: settings?.checkout_template ?? null,
    logoUrl: settings?.branding_logo_url ?? null,
    headerBackgroundColor: settings?.branding_header_background_color ?? null,
    backgroundColor: settings?.branding_background_color ?? null,
    buttonColor: settings?.branding_button_color ?? null,
    textColor: settings?.branding_text_color ?? null,
    faviconUrl: settings?.favicon_url ?? null,
    analytics: {
      gaMeasurementId: settings?.ga_measurement_id ?? null,
      gtmContainerId: settings?.gtm_container_id ?? null,
      metaPixelId: settings?.meta_pixel_id ?? null,
    },
  };
}

function emptyToNull(value: string | null | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

function toPublicSeason(season: HajjSeasonRow): PublicHajjSeason {
  return {
    label: season.label,
    slug: season.slug,
    hijriYear: season.hijri_year,
    expectedStartDate: season.expected_start_date,
    expectedEndDate: season.expected_end_date,
    registrationOpensAt: season.registration_opens_at,
    registrationClosesAt: season.registration_closes_at,
    status: season.status,
    minAge: season.min_age,
    maxPersons: season.max_persons,
    privacyUrl: emptyToNull(season.privacy_url),
    whatsappNumber: emptyToNull(season.contact?.whatsapp_number),
    communityUrl: emptyToNull(season.contact?.community_url),
    saudiPartnerNames: (season.saudi_partner_names ?? []).filter((name) => name.trim()),
    passportCopyRequirement: season.passport_copy_requirement,
    photoRequirement: season.photo_requirement,
  };
}

/** Pure: row data in, the view the pages render out. No database ids. */
export function buildPublicHajjSeasonView(input: PublicSeasonViewInput): PublicHajjSeasonView {
  const organization = toPublicOrganization(input.organization, input.settings);
  const season = toPublicSeason(input.season);
  const variables = buildSeasonTextVariables({
    organizationName: organization.name,
    seasonLabel: season.label,
    hijriYear: season.hijriYear,
    dates: formatDutchDateRange(season.expectedStartDate, season.expectedEndDate),
    partnerNames: season.saudiPartnerNames,
  });

  return {
    organization,
    season,
    registrationState: resolveRegistrationState(season, input.now),
    content: interpolateContent(mergeSeasonContent(input.season.content), variables),
    steps: resolveDefaultSteps(variables),
    basePath: input.basePath,
    isPreview: input.isPreview,
  };
}
