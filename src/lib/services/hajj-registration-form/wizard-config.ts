import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';

import type { HajjDocumentRequirement, PublicHajjSeasonView } from '@/lib/types/hajj';
import type { HajjRegistrationRules } from '@/lib/validations/hajj-registration-rules';

// Card #683: what the registration wizard (a client component) gets from the season page. Only
// public values; no database ids.

// No privacy page of its own: the organization is pointed at the Rihlaah privacy statement.
export const RIHLAAH_PRIVACY_URL = 'https://rihlaah.com/privacy';

export interface HajjWizardConfig {
  orgSlug: string;
  seasonSlug: string;
  basePath: string;
  organizationName: string;
  organizationEmail: string | null;
  organizationPhone: string | null;
  whatsappNumber: string | null;
  seasonLabel: string;
  datesLabel: string;
  expectedStartDate: string;
  minAge: number | null;
  maxPersons: number;
  privacyUrl: string;
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
  isPreview: boolean;
}

export function toHajjWizardConfig(view: PublicHajjSeasonView): HajjWizardConfig {
  const { organization, season } = view;
  return {
    orgSlug: organization.slug,
    seasonSlug: season.slug,
    basePath: view.basePath,
    organizationName: organization.name,
    organizationEmail: organization.email,
    organizationPhone: organization.phone,
    whatsappNumber: season.whatsappNumber,
    seasonLabel: season.label,
    datesLabel: formatDutchDateRange(season.expectedStartDate, season.expectedEndDate),
    expectedStartDate: season.expectedStartDate,
    minAge: season.minAge,
    maxPersons: season.maxPersons,
    privacyUrl: season.privacyUrl ?? RIHLAAH_PRIVACY_URL,
    passportCopyRequirement: season.passportCopyRequirement,
    photoRequirement: season.photoRequirement,
    isPreview: view.isPreview,
  };
}

export function wizardRules(config: HajjWizardConfig): HajjRegistrationRules {
  return {
    maxPersons: config.maxPersons,
    passportCopyRequirement: config.passportCopyRequirement,
    photoRequirement: config.photoRequirement,
  };
}
