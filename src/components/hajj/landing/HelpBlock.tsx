import Image from 'next/image';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import {
  BODY_TEXT,
  PAGE_CONTAINER,
  POINT_SUBTITLE,
  POINT_TITLE,
  SECTION_SPACING,
  SECTION_TITLE,
} from '@/lib/utils/hajj-landing-styles';

import type { HajjLandingPhoto, HajjSeasonContent } from '@/lib/types/hajj';

interface HelpBlockProps {
  trust: HajjSeasonContent['trust'];
  priceText: string;
  photo: HajjLandingPhoto | null;
}

// "Zo helpt {organisatie} u": photo left, heading, intro and a 2 x 2 grid of points
// right. The price note is a plain paragraph under the grid. Without a photo (the generic
// skin) the text sits in a white card instead.
export default function HelpBlock({ trust, priceText, photo }: HelpBlockProps) {
  if (!photo) {
    return <GenericHelpCard trust={trust} priceText={priceText} />;
  }
  return (
    <section
      aria-labelledby="trust-title"
      className={`${PAGE_CONTAINER} ${SECTION_SPACING} grid gap-[50px] lg:grid-cols-[minmax(0,551fr)_minmax(0,659fr)] lg:gap-x-16 xl:gap-x-[130px]`}
    >
      <div className="relative aspect-[350/374] overflow-hidden rounded-[30px] shadow-[4px_0_93px_10px_rgba(0,0,0,0.05)] lg:aspect-[551/714]">
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes="(min-width: 1024px) 551px, 100vw"
          className="object-cover"
        />
      </div>
      <div className={`${BODY_TEXT} lg:mt-[50px]`}>
        <h2 id="trust-title" dir="auto" className={SECTION_TITLE}>
          {trust.title}
        </h2>
        <p dir="auto" className="mt-5 mb-[14.4px]">
          {trust.intro}
        </p>
        <ul className="mt-[50px] grid grid-cols-2 gap-x-5 gap-y-6 md:mt-[65px] md:gap-x-[35px] md:gap-y-[30px]">
          {trust.items.map((item) => (
            <li key={item.title}>
              <h3 dir="auto" className={POINT_TITLE}>
                {item.title}
              </h3>
              {item.subtitle && (
                <p dir="auto" className={`mt-[5px] ${POINT_SUBTITLE}`}>
                  {item.subtitle}
                </p>
              )}
              <p dir="auto" className="mt-2">
                {item.text}
              </p>
            </li>
          ))}
        </ul>
        <p dir="auto" className="mt-10">
          {priceText}
        </p>
      </div>
    </section>
  );
}

// Without a photo (the generic skin) the same text sits in a white card of the booking page: a
// 32 px rounded panel with the title at the top and the points in two columns.
function GenericHelpCard({ trust, priceText }: Pick<HelpBlockProps, 'trust' | 'priceText'>) {
  return (
    <section aria-labelledby="trust-title" className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
      <div className={`${PANEL_CARD} ${BODY_TEXT}`}>
        <h2 id="trust-title" dir="auto" className={SECTION_TITLE}>
          {trust.title}
        </h2>
        <p dir="auto" className="mt-4">
          {trust.intro}
        </p>
        <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          {trust.items.map((item) => (
            <li key={item.title}>
              <h3 dir="auto" className={POINT_TITLE}>
                {item.title}
              </h3>
              {item.subtitle && (
                <p dir="auto" className={`mt-1 ${POINT_SUBTITLE}`}>
                  {item.subtitle}
                </p>
              )}
              <p dir="auto" className="mt-2">
                {item.text}
              </p>
            </li>
          ))}
        </ul>
        <p dir="auto" className="mt-8">
          {priceText}
        </p>
      </div>
    </section>
  );
}
