import Image from 'next/image';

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
// right. Without a photo the text takes the full width. The price note is a plain
// paragraph under the grid.
export default function HelpBlock({ trust, priceText, photo }: HelpBlockProps) {
  return (
    <section
      aria-labelledby="trust-title"
      className={`${PAGE_CONTAINER} ${SECTION_SPACING} grid gap-[50px] ${
        photo ? 'lg:grid-cols-[minmax(0,551fr)_minmax(0,659fr)] lg:gap-x-16 xl:gap-x-[130px]' : ''
      }`}
    >
      {photo && (
        <div className="relative aspect-[350/374] overflow-hidden rounded-[30px] shadow-[4px_0_93px_10px_rgba(0,0,0,0.05)] lg:aspect-[551/714]">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 551px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      <div className={`${BODY_TEXT} ${photo ? 'lg:mt-[50px]' : 'max-w-[900px]'}`}>
        <h2 id="trust-title" className={SECTION_TITLE}>
          {trust.title}
        </h2>
        <p className="mt-5 mb-[14.4px]">{trust.intro}</p>
        <ul className="mt-[50px] grid grid-cols-2 gap-x-5 gap-y-6 md:mt-[65px] md:gap-x-[35px] md:gap-y-[30px]">
          {trust.items.map((item) => (
            <li key={item.title}>
              <h3 className={POINT_TITLE}>{item.title}</h3>
              {item.subtitle && <p className={`mt-[5px] ${POINT_SUBTITLE}`}>{item.subtitle}</p>}
              <p className="mt-2">{item.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-10">{priceText}</p>
      </div>
    </section>
  );
}
