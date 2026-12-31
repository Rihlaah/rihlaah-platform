import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';
import { isCelebrityHajjTemplate, rendersCustomHajjTemplate } from '@/lib/utils/checkout-templates';

import { CELEBRITY_SEASON_CONTENT } from './celebrity-season-content';
import { CELEBRITY_BOOK_COPY } from './celebrity-steps-book';
import { CELEBRITY_PREPARE_COPY } from './celebrity-steps-prepare';
import { defaultSeasonContent } from './default-season-content';
import { defaultStepTemplates } from './default-season-steps';
import { formatSeasonDateRange } from './hajj-season-dates';
import { resolveRegistrationState } from './registration-state';
import {
  interpolateContent,
  mergeSeasonContent,
  resolveDefaultSteps,
} from './resolve-season-content';
import { seasonDisplayLabel } from './season-display-label';
import { DUTCH_SEASON_LANGUAGE, type SeasonLanguage } from './season-language';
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
import type { HajjPackagesOverview } from '@/lib/types/hajj-packages-overview';

export interface PublicSeasonViewInput {
  organization: HajjOrganizationRow;
  settings: HajjOrganizationSettingsRow | null;
  season: HajjSeasonRow;
  basePath: string;
  isPreview: boolean;
  now?: Date;
  // The language of the default texts; Dutch without it. An organization with its own Hajj
  // template always gets Dutch, whatever is passed (card #703).
  language?: SeasonLanguage;
  // Read by the caller; without it the page has no packages overview.
  packages?: HajjPackagesOverview | null;
}

const NO_SETTINGS: HajjOrganizationSettingsRow = {
  checkout_template: null,
  favicon_url: null,
  branding_logo_url: null,
  branding_header_background_color: null,
  branding_background_color: null,
  branding_button_color: null,
  branding_text_color: null,
  branding_header_image_url: null,
  ga_measurement_id: null,
  gtm_container_id: null,
  meta_pixel_id: null,
};

function toPublicOrganization(
  organization: HajjOrganizationRow,
  settings: HajjOrganizationSettingsRow | null,
): PublicHajjOrganization {
  const row = settings ?? NO_SETTINGS;
  return {
    name: organization.company_name ?? organization.slug,
    slug: organization.slug,
    email: organization.email,
    phone: organization.phone,
    checkoutTemplate: row.checkout_template,
    logoUrl: row.branding_logo_url,
    headerBackgroundColor: row.branding_header_background_color,
    backgroundColor: row.branding_background_color,
    buttonColor: row.branding_button_color,
    textColor: row.branding_text_color,
    headerImageUrl: row.branding_header_image_url,
    faviconUrl: row.favicon_url,
    business: {
      address: organization.address,
      postalCode: organization.postal_code,
      city: organization.city,
      cocNumber: organization.coc_number,
      vatNumber: organization.vat_number,
    },
    analytics: {
      gaMeasurementId: row.ga_measurement_id,
      gtmContainerId: row.gtm_container_id,
      metaPixelId: row.meta_pixel_id,
    },
  };
}

function emptyToNull(value: string | null | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

function toPublicSeason(season: HajjSeasonRow, language: SeasonLanguage): PublicHajjSeason {
  return {
    label: seasonDisplayLabel(season.label, season.expected_start_date, language.locale),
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
    passportCopyRequirement: documentRequirementOf(season.passport_copy_requirement),
    photoRequirement: documentRequirementOf(season.photo_requirement),
    features: normalizeHajjFeatures(season.features),
  };
}

function languageOf(input: PublicSeasonViewInput, usesOwnTemplate: boolean): SeasonLanguage {
  return usesOwnTemplate ? DUTCH_SEASON_LANGUAGE : (input.language ?? DUTCH_SEASON_LANGUAGE);
}

/** Pure: row data in, the view the pages render out. No database ids. */
export function buildPublicHajjSeasonView(input: PublicSeasonViewInput): PublicHajjSeasonView {
  const organization = toPublicOrganization(input.organization, input.settings);
  const isCelebrity = isCelebrityHajjTemplate(organization.checkoutTemplate);
  const language = languageOf(input, rendersCustomHajjTemplate(organization.checkoutTemplate));
  const season = toPublicSeason(input.season, language);
  const variables = buildSeasonTextVariables({
    organizationName: organization.name,
    seasonLabel: season.label,
    hijriYear: season.hijriYear,
    dates: formatSeasonDateRange(season.expectedStartDate, season.expectedEndDate, language.locale),
    partnerNames: season.saudiPartnerNames,
    language,
  });
  if (isCelebrity && season.saudiPartnerNames.length === 0) {
    variables.partnerLine = 'We laten je weten welke aanbieder je kiest.';
  }

  return {
    organization,
    season,
    registrationState: resolveRegistrationState(season, input.now),
    content: interpolateContent(
      mergeSeasonContent(
        input.season.content,
        isCelebrity ? CELEBRITY_SEASON_CONTENT : defaultSeasonContent(language.translate),
      ),
      variables,
    ),
    steps: resolveDefaultSteps(
      variables,
      isCelebrity ? { ...CELEBRITY_PREPARE_COPY, ...CELEBRITY_BOOK_COPY } : undefined,
      defaultStepTemplates(language.translate),
    ),
    basePath: input.basePath,
    isPreview: input.isPreview,
    packages: input.packages ?? null,
  };
}
