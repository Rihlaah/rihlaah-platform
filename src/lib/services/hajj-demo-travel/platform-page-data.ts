import { RIHLAAH_PRIVACY_URL } from '@/lib/services/hajj-registration-form/registration-form-config';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';

import type { HajjPageData } from './hajj-page-types';
import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #763: the public season view as the data of the Demo Travel Hajj page. The page speaks of
// "Demo Travel", also for an organization whose name has an addition ("Demo Travel - Reverse Proxy").

const NAME_ADDITION = /\s+-\s+.*$/;

/** The name without its addition: "Demo Travel - Reverse Proxy" is "Demo Travel". */
export function brandNameOf(companyName: string): string {
  return companyName.replace(NAME_ADDITION, '');
}

type PageTexts = Pick<PublicHajjSeasonView, 'content' | 'steps'>;

/** The texts with the brand name in the place of the full company name. */
function withBrandName({ content, steps }: PageTexts, companyName: string): PageTexts {
  const inJson = (text: string) => JSON.stringify(text).slice(1, -1);
  const texts = JSON.stringify({ content, steps });
  return JSON.parse(
    texts.replaceAll(inJson(companyName), inJson(brandNameOf(companyName))),
  ) as PageTexts;
}

export function toDemoTravelPageData(
  view: PublicHajjSeasonView,
  images: HajjPageData['images'],
): HajjPageData {
  const { organization, season } = view;
  const { content, steps } = withBrandName(view, organization.name);
  return {
    orgSlug: organization.slug,
    seasonSlug: season.slug,
    label: season.label,
    hijriYear: season.hijriYear,
    state: view.registrationState,
    opensAt: season.registrationOpensAt,
    isPreview: view.isPreview,
    maxCompanions: maxCompanionsOf(season),
    requirements: { pasfoto: season.photoRequirement, passport: season.passportCopyRequirement },
    features: season.features,
    privacyUrl: season.privacyUrl ?? RIHLAAH_PRIVACY_URL,
    whatsappNumber: season.whatsappNumber,
    communityUrl: season.communityUrl,
    email: organization.email,
    phone: organization.phone,
    heroTitle: content.heroTitle,
    heroIntro: content.heroIntro,
    guideTitle: content.guideTitle,
    guideIntro: content.guideIntro,
    trust: content.trust,
    price: content.price,
    phases: content.phases,
    faq: content.faq,
    steps,
    team: content.team,
    days: content.days,
    customQuestions: content.customQuestions,
    images,
  };
}
