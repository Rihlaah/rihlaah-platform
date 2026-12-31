import { seasonYear } from '@/lib/services/hajj/season-year';
import { isCelebrityHajjTemplate } from '@/lib/utils/checkout-templates';
import {
  GUIDE_SECTION_PADDING,
  LANDING_PADDING,
  PAGE_CONTAINER,
  SECTION_SPACING,
} from '@/lib/utils/hajj-landing-styles';
import CelebrityFaqSection from '@/components/hajj/celebrity-faq/CelebrityFaqSection';
import HajjGuide from '@/components/hajj/guide/HajjGuide';
import PackagesOverviewSection from '@/components/hajj/packages-overview/PackagesOverviewSection';
import { resolveHajjSkin } from '@/components/hajj/shell/HajjSkin';

import FaqBlock from './FaqBlock';
import HajjDaysSection from './HajjDaysSection';
import HajjGuidesSection from './HajjGuidesSection';
import HajjHero from './HajjHero';
import HajjReviewsSection from './HajjReviewsSection';
import HelpBlock from './HelpBlock';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

interface HajjLandingProps {
  view: PublicHajjSeasonView;
  // The registration form of guide step 1 (or the closed / not-yet-open notice).
  registrationSlot?: ReactNode;
  // The photos per person for guide step 2, under its explanation.
  photoToolSlot?: ReactNode;
}

// The public information page of a season: hero, the days, "Zo helpt ... u", the packages
// overview, the guides and reviews, the step guide and the FAQ. It renders inside HajjPageShell.
export default function HajjLanding({ view, registrationSlot, photoToolSlot }: HajjLandingProps) {
  const { season, organization, content } = view;
  const skin = resolveHajjSkin(organization);
  const { photos } = skin;
  return (
    <main className={LANDING_PADDING}>
      <div
        style={skin.heroBandStyle ?? undefined}
        className={skin.heroBandStyle ? 'pb-10 md:pb-[70px]' : undefined}
      >
        <HajjHero view={view} photos={photos} />
      </div>
      {season.features.dates && <HajjDaysSection days={content.days} />}
      <HelpBlock
        trust={content.trust}
        priceText={content.price.text}
        photo={photos?.help ?? null}
      />
      {view.packages && (
        <PackagesOverviewSection overview={view.packages} year={seasonYear(season)} />
      )}
      {season.features.team && <HajjGuidesSection guides={content.team.guides} />}
      {season.features.team && <HajjReviewsSection reviews={content.team.reviews} />}
      <div className={`${SECTION_SPACING} ${GUIDE_SECTION_PADDING}`}>
        <div className={PAGE_CONTAINER}>
          <HajjGuide
            steps={view.steps}
            phaseLabels={content.phases}
            title={content.guideTitle}
            intro={content.guideIntro}
            organizationName={organization.name}
            orgSlug={organization.slug}
            seasonSlug={season.slug}
            basePath={view.basePath}
            whatsappNumber={season.whatsappNumber}
            registrationSlot={registrationSlot}
            registrationState={view.registrationState}
            isPreview={view.isPreview}
            photoToolSlot={photoToolSlot}
          />
        </div>
      </div>
      {isCelebrityHajjTemplate(organization.checkoutTemplate) ? (
        <CelebrityFaqSection />
      ) : (
        <FaqBlock items={content.faq} />
      )}
    </main>
  );
}
