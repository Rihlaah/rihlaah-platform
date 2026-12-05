import { ACTION_TILES_ID, PAGE_CONTAINER, SECTION_SPACING } from '@/lib/utils/hajj-landing-styles';
import HajjGuide from '@/components/hajj/guide/HajjGuide';

import ActionTiles from './ActionTiles';
import FaqBlock from './FaqBlock';
import HajjHero from './HajjHero';
import RegistrationNotice from './RegistrationNotice';
import { PriceBlock, TrustBlock } from './TrustAndPrice';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

interface HajjLandingProps {
  view: PublicHajjSeasonView;
  // The photo tool for guide step 2 (tab "Foto's klaarmaken").
  photoToolSlot?: ReactNode;
}

// The public information page of a season: hero, tiles, trust, price, the
// step guide, FAQ and the sticky actions. It renders inside HajjPageShell.
export default function HajjLanding({ view, photoToolSlot }: HajjLandingProps) {
  const { season, organization, content } = view;
  return (
    <main className="pb-8 md:pb-28">
      <HajjHero view={view} />
      <div className={`${PAGE_CONTAINER} -mt-2 flex flex-col gap-4 pb-4`}>
        <RegistrationNotice view={view} />
        <div id={ACTION_TILES_ID}>
          <ActionTiles view={view} />
        </div>
      </div>
      <TrustBlock trust={content.trust} />
      <PriceBlock price={content.price} />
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
          canRegister={view.registrationState === 'open'}
          photoToolSlot={photoToolSlot}
        />
      </div>
      <FaqBlock items={content.faq} />
    </main>
  );
}
