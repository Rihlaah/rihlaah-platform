import { isCelebrityHajjTemplate } from '@/lib/utils/checkout-templates';

import type {
  HajjCustomQuestion,
  HajjDocumentRequirement,
  PublicHajjSeasonView,
} from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';
import type { HajjRegistrationRules } from '@/lib/validations/hajj-registration-rules';

// Card #683: what the registration form in guide step 1 (a client component) gets from the season
// page. Only public values; no database ids.

// No privacy page of its own: the organization is pointed at the Rihlaah privacy statement.
export const RIHLAAH_PRIVACY_URL = 'https://rihlaah.com/privacy';

export interface HajjRegistrationFormConfig {
  orgSlug: string;
  seasonSlug: string;
  organizationName: string;
  organizationEmail: string | null;
  organizationPhone: string | null;
  whatsappNumber: string | null;
  maxPersons: number;
  privacyUrl: string;
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
  isOpen: boolean;
  isPreview: boolean;
  // Card #763: the optional features of the season.
  features: HajjSeasonFeatures;
  // The organiser's own questions.
  customQuestions: HajjCustomQuestion[];
  // The form of the Celebrity Hajj page, which behaves like the one on celebrityhajj.nl.
  isCelebrityStyle?: boolean;
}

export function toHajjRegistrationFormConfig(
  view: PublicHajjSeasonView,
): HajjRegistrationFormConfig {
  const { organization, season } = view;
  return {
    orgSlug: organization.slug,
    seasonSlug: season.slug,
    organizationName: organization.name,
    organizationEmail: organization.email,
    organizationPhone: organization.phone,
    whatsappNumber: season.whatsappNumber,
    maxPersons: season.maxPersons,
    privacyUrl: season.privacyUrl ?? RIHLAAH_PRIVACY_URL,
    passportCopyRequirement: season.passportCopyRequirement,
    photoRequirement: season.photoRequirement,
    isOpen: view.registrationState === 'open',
    isPreview: view.isPreview,
    features: season.features,
    customQuestions: view.content.customQuestions,
    isCelebrityStyle: isCelebrityHajjTemplate(organization.checkoutTemplate),
  };
}

export function registrationRulesOf(config: HajjRegistrationFormConfig): HajjRegistrationRules {
  return {
    maxPersons: config.maxPersons,
    passportCopyRequirement: config.passportCopyRequirement,
    photoRequirement: config.photoRequirement,
    features: config.features,
    customQuestions: config.customQuestions,
  };
}
