import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';
import { BODY_TEXT, HERO_TITLE, PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';

import GenericHajjHero from './GenericHajjHero';
import HeroActions from './HeroActions';
import HeroPhotos from './HeroPhotos';
import RegistrationNotice from './RegistrationNotice';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjLandingPhotos, PublicHajjSeasonView } from '@/lib/types/hajj';

const DUTCH_LANDING = dutchText('hajj.public.landing');

// "HADJ MEI 2027 · 1448 AH". No dates: every package of the season has its own dates. The label is
// what the organization typed (plus the month); only the "AH" suffix follows the language.
export function buildEyebrow(
  view: PublicHajjSeasonView,
  translate: Translate = DUTCH_LANDING,
): string {
  const { season } = view;
  return translate('eyebrow', { label: season.label.toUpperCase(), year: season.hijriYear });
}

interface HajjHeroProps {
  view: PublicHajjSeasonView;
  photos: HajjLandingPhotos | null;
}

// Celebrity skin: phone: title, photos, text. From 1024 px: photos left, title and text right,
// centred against the photos (rows 1 and 4 are the spacers). A skin without photos (the generic
// one) gets the booking-page hero instead.
export default function HajjHero({ view, photos }: HajjHeroProps) {
  const translate = useTranslations('hajj.public.landing');
  const eyebrow = buildEyebrow(view, translate);
  if (!photos) {
    return <GenericHajjHero view={view} eyebrow={eyebrow} title={view.content.heroTitle} />;
  }
  return (
    <section
      className={`${PAGE_CONTAINER} grid gap-x-5 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[1fr_auto_auto_1fr] xl:grid-cols-[minmax(0,643px)_minmax(0,630px)]`}
    >
      <div className="lg:col-start-2 lg:row-start-2">
        <p className="mb-4 inline-block rounded-[7px] bg-[var(--hajj-accent)] px-[13px] py-[7px] text-sm font-medium text-[var(--hajj-accent-text)] md:text-[18px]">
          {eyebrow}
        </p>
        <h1 dir="auto" className={HERO_TITLE}>
          {view.content.heroTitle}
        </h1>
      </div>
      <HeroPhotos photos={photos.hero} />
      <div className={`mt-10 lg:col-start-2 lg:row-start-3 lg:mt-5 ${BODY_TEXT}`}>
        <p dir="auto" className="mb-[14.4px] text-[18px]">
          {view.content.heroIntro}
        </p>
        <p dir="auto" className="mb-[14.4px] text-[18px] md:mt-[27px]">
          {view.content.heroBody}
        </p>
        <RegistrationNotice view={view} />
        <HeroActions view={view} />
      </div>
    </section>
  );
}
