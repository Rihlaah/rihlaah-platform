import {
  DEMO_TRAVEL_SKIN_ID,
  GUIDE_SECTION_PADDING,
  LANDING_PADDING,
  PAGE_CONTAINER,
  SECTION_SPACING,
} from '@/lib/utils/hajj-landing-styles';
import DemoTravelHajjHero from '@/components/hajj/demo-travel/DemoTravelHajjHero';
import HajjGuide from '@/components/hajj/guide/HajjGuide';
import { resolveHajjSkin } from '@/components/hajj/shell/HajjSkin';

import FaqBlock from './FaqBlock';
import HajjDaysSection from './HajjDaysSection';
import HajjHero from './HajjHero';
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

// The public information page of a season: hero, "Zo helpt ... u", the step
// guide and the FAQ. It renders inside HajjPageShell.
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
        {skin.skinId === DEMO_TRAVEL_SKIN_ID ? (
          <DemoTravelHajjHero view={view} />
        ) : (
          <HajjHero view={view} photos={photos} />
        )}
      </div>
      {season.features.dates && <HajjDaysSection />}
      <HelpBlock
        trust={content.trust}
        priceText={content.price.text}
        photo={photos?.help ?? null}
      />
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
            showWherePicker={skin.skinId !== DEMO_TRAVEL_SKIN_ID}
          />
        </div>
      </div>
      <FaqBlock items={content.faq} />
    </main>
  );
}
