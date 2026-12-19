import { useTranslations } from 'next-intl';

import { DEMO_TRAVEL_FONT_VARIABLES } from '@/components/booking/templates-demo-travels/DemoTravelsFonts';
import RegistrationNotice from '@/components/hajj/landing/RegistrationNotice';

import HeroChoiceMenu from './HeroChoiceMenu';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #763: the hero of the Demo Travel Hajj page (Noor style): season chip, title, lead, the
// WhatsApp community button, and the "Waar bent u nu?" menu in a card. No photo yet: the real Hajj
// photos come from the organisation.

export default function DemoTravelHajjHero({ view }: { view: PublicHajjSeasonView }) {
  const translate = useTranslations('hajj.public.landing');
  const { season, content } = view;
  const communityUrl = season.communityUrl;
  return (
    <section
      className={`dts-root dts-hajj dts-hero ${DEMO_TRAVEL_FONT_VARIABLES}`}
      data-theme="light"
    >
      <div className="dts-hero__grid container">
        <div>
          <p className="dts-hero__chip">
            {translate('eyebrow', { label: season.label.toUpperCase(), year: season.hijriYear })}
          </p>
          <h1 dir="auto" className="dts-hero__title">
            {content.heroTitle}
          </h1>
          <p dir="auto" className="dts-hero__lead">
            {content.heroIntro}
          </p>
          <RegistrationNotice view={view} />
          {communityUrl && (
            <a
              className="btn btn--secondary"
              href={communityUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-hajj-event="hero_click"
              data-hajj-target="community"
            >
              {translate('community')}
            </a>
          )}
        </div>
        {view.registrationState === 'open' && <HeroChoiceMenu />}
      </div>
    </section>
  );
}
