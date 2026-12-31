import Image from 'next/image';

import { faqTopicAnchor } from '@/lib/services/hajj/celebrity-faq';
import { CHH_FAQ_PHOTO } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';

import {
  DocumentsIllustration,
  PackagesIllustration,
  PaymentIllustration,
  RegistrationIllustration,
  VisaIllustration,
} from './FaqIllustrations';
import { AccountSizeBlock, MinimumStayBlock, RegistrationCheckBlock } from './FaqInfoBlocks';
import FaqQuestionRow from './FaqQuestionRow';

import type { CelebrityFaqTopic, CelebrityFaqTopicId } from '@/lib/services/hajj/celebrity-faq';
import type { ReactNode } from 'react';

const CREAM = 'bg-[var(--hajj-surface-deep)] text-[var(--hajj-ink)]';
const GOLD = 'bg-[var(--hajj-accent)] text-[var(--hajj-ink)]';
const DARK = 'bg-[var(--hajj-ink)] text-[#FCF9EF]';

const BANNER_TITLE =
  'text-[clamp(30px,3.4vw,46px)] leading-[1.08] font-bold tracking-[-0.035em] text-inherit';

// The banner of a topic: its colour and illustration. The topic without one has the photo.
const BANNERS: Partial<Record<CelebrityFaqTopicId, { colors: string; illustration: ReactNode }>> = {
  registratie: { colors: CREAM, illustration: <RegistrationIllustration /> },
  account: { colors: GOLD, illustration: <DocumentsIllustration /> },
  betaling: { colors: DARK, illustration: <PaymentIllustration /> },
  pakketten: { colors: CREAM, illustration: <PackagesIllustration /> },
  visum: { colors: GOLD, illustration: <VisaIllustration /> },
};

const INFO_BLOCKS: Partial<Record<CelebrityFaqTopicId, ReactNode>> = {
  account: (
    <div className="mt-5 flex flex-col gap-5 md:mb-4 md:flex-row">
      <AccountSizeBlock />
      <RegistrationCheckBlock />
    </div>
  ),
  pakketten: <MinimumStayBlock />,
};

interface FaqTopicProps {
  topic: CelebrityFaqTopic;
  /** Position of the first question in the whole FAQ, from 1. */
  firstNumber: number;
}

export default function FaqTopic({ topic, firstNumber }: FaqTopicProps) {
  const titleId = `${topic.id}-titel`;
  return (
    <section id={faqTopicAnchor(topic.id)} aria-labelledby={titleId} className="pt-12">
      <TopicBanner topic={topic} titleId={titleId} />
      <div className="pt-3.5">
        {topic.questions.map((item, index) => (
          <FaqQuestionRow
            key={item.question}
            item={item}
            number={firstNumber + index}
            isInitiallyOpen={firstNumber + index === 1}
          />
        ))}
      </div>
      {INFO_BLOCKS[topic.id]}
    </section>
  );
}

function TopicBanner({ topic, titleId }: { topic: CelebrityFaqTopic; titleId: string }) {
  const [firstLine, secondLine] = topic.bannerLines;
  const banner = BANNERS[topic.id];
  const title = (
    <h3 id={titleId} className={BANNER_TITLE}>
      {firstLine} <br />
      {secondLine}
    </h3>
  );
  if (!banner) {
    return <PhotoBanner title={title} />;
  }
  return (
    <div
      className={`${banner.colors} flex flex-col justify-between gap-6 rounded-[30px] px-6 pt-7 pb-6 md:min-h-[220px] md:flex-row md:items-center md:gap-10 md:px-[clamp(24px,4.5vw,64px)] md:py-5`}
    >
      {title}
      {banner.illustration}
    </div>
  );
}

function PhotoBanner({ title }: { title: ReactNode }) {
  return (
    <div className={`${DARK} flex flex-col overflow-hidden rounded-[30px] md:flex-row`}>
      <div className="flex items-center px-[clamp(24px,4.5vw,64px)] py-10 md:w-1/2">{title}</div>
      <div className="relative h-[200px] md:h-[260px] md:w-1/2">
        <Image
          src={CHH_FAQ_PHOTO.src}
          alt={CHH_FAQ_PHOTO.alt}
          fill
          sizes="(min-width: 1500px) 700px, (min-width: 768px) 50vw, 100vw"
          className="object-cover object-[50%_30%]"
        />
      </div>
    </div>
  );
}
