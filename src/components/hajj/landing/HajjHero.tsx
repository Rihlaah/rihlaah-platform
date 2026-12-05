import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { BODY_TEXT, HERO_TITLE, PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';

import GenericHajjHero from './GenericHajjHero';
import HeroActions from './HeroActions';
import HeroPhotos from './HeroPhotos';
import RegistrationNotice from './RegistrationNotice';

import type { HajjLandingPhotos, PublicHajjSeasonView } from '@/lib/types/hajj';

// "HADJ 2027 · 1 mei – 25 mei 2027 · 1448 AH": all three parts come from the season.
export function buildEyebrow(view: PublicHajjSeasonView): string {
  const { season } = view;
  const dates = formatDutchDateRange(season.expectedStartDate, season.expectedEndDate);
  return `${season.label.toUpperCase()} · ${dates} · ${season.hijriYear} AH`;
}

interface HajjHeroProps {
  view: PublicHajjSeasonView;
  photos: HajjLandingPhotos | null;
}

// Celebrity skin: phone: title, photos, text. From 1024 px: photos left, title and text right,
// centred against the photos (rows 1 and 4 are the spacers). A skin without photos (the generic
// one) gets the booking-page hero instead.
export default function HajjHero({ view, photos }: HajjHeroProps) {
  if (!photos) {
    return (
      <GenericHajjHero view={view} eyebrow={buildEyebrow(view)} title={view.content.heroTitle} />
    );
  }
  return (
    <section
      className={`${PAGE_CONTAINER} grid gap-x-5 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[1fr_auto_auto_1fr] xl:grid-cols-[643px_630px]`}
    >
      <div className="lg:col-start-2 lg:row-start-2">
        <p className="mb-4 inline-block rounded-[7px] bg-[var(--hajj-accent)] px-[13px] py-[7px] text-sm font-medium text-[var(--hajj-accent-text)] md:text-[18px]">
          {buildEyebrow(view)}
        </p>
        <h1 className={HERO_TITLE}>{view.content.heroTitle}</h1>
      </div>
      <HeroPhotos photos={photos.hero} />
      <div className={`mt-10 lg:col-start-2 lg:row-start-3 lg:mt-5 ${BODY_TEXT}`}>
        <p className="mb-[14.4px] text-[18px]">{view.content.heroIntro}</p>
        <p className="mb-[14.4px] text-[18px] md:mt-[27px]">{view.content.heroBody}</p>
        <RegistrationNotice view={view} />
        <HeroActions view={view} />
      </div>
    </section>
  );
}
