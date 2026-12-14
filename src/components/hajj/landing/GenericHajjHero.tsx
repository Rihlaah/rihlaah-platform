import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { HERO_TITLE, PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';

import HeroActions from './HeroActions';
import RegistrationNotice from './RegistrationNotice';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

interface GenericHajjHeroProps {
  view: PublicHajjSeasonView;
  // "HADJ 2027 · 1 mei – 25 mei 2027 · 1448 AH", the dates line under the title.
  eyebrow: string;
  title: string;
}

// The cover picture of the booking page, in its 32 px rounded frame. It stretches to the height of
// the card next to it.
function CoverImage({ src }: { src: string }) {
  const translate = useTranslations('hajj.public.landing');
  return (
    <div className="relative min-h-[260px] overflow-hidden rounded-[32px] border border-gray-100/50 bg-white shadow-sm lg:col-span-3">
      <Image
        src={src}
        alt={translate('coverAlt')}
        fill
        sizes="(min-width: 1024px) 720px, 100vw"
        className="object-cover"
        priority
      />
    </div>
  );
}

// The hero of an organization without a custom Hajj template, as the top of its booking page: the
// header band runs behind it, a white card holds the title, the dates line, the intro and the
// buttons, and the booking cover picture (when the organization has one) sits next to the card.
export default function GenericHajjHero({ view, eyebrow, title }: GenericHajjHeroProps) {
  const coverUrl = view.organization.headerImageUrl;
  return (
    <section className={`${PAGE_CONTAINER} pt-8 pb-12`}>
      <div className={`grid grid-cols-1 items-stretch gap-8 ${coverUrl ? 'lg:grid-cols-5' : ''}`}>
        {coverUrl && <CoverImage src={coverUrl} />}
        <div className={`${PANEL_CARD} text-start ${coverUrl ? 'lg:col-span-2' : ''}`}>
          <h1 dir="auto" className={HERO_TITLE}>
            {title}
          </h1>
          <p className="mt-2 text-lg font-medium text-[var(--hajj-ink)]">{eyebrow}</p>
          <div className="mt-6 text-lg leading-7">
            <p dir="auto">{view.content.heroIntro}</p>
            <p dir="auto" className="mt-4">
              {view.content.heroBody}
            </p>
          </div>
          <RegistrationNotice view={view} />
          <HeroActions view={view} />
        </div>
      </div>
    </section>
  );
}
