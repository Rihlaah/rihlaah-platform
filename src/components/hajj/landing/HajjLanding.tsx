import { PAGE_CONTAINER, SECTION_SPACING } from '@/lib/utils/hajj-landing-styles';
import HajjGuide from '@/components/hajj/guide/HajjGuide';
import { resolveHajjSkin } from '@/components/hajj/shell/HajjSkin';

import FaqBlock from './FaqBlock';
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
  const photos = resolveHajjSkin(organization).photos;
  return (
    <main className="pb-[70px] md:pb-[130px]">
      <HajjHero view={view} photos={photos} />
      <HelpBlock
        trust={content.trust}
        priceText={content.price.text}
        photo={photos?.help ?? null}
      />
      <div className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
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
      <FaqBlock items={content.faq} />
    </main>
  );
}
