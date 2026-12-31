import { ArrowDown } from 'lucide-react';

import { CELEBRITY_FAQ_TOPICS, faqTopicAnchor } from '@/lib/services/hajj/celebrity-faq';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';

const OVERVIEW_TITLE =
  'mb-6 text-[32px] leading-[1.15] font-bold tracking-[-0.03em] text-[var(--hajj-ink)]';

const FACTS = [
  {
    value: 'Nu live',
    text: 'Pakketten en prijzen bekijken en vergelijken op Nusuk',
    colors: 'bg-[var(--hajj-surface-deep)] text-[var(--hajj-ink)]',
  },
  {
    value: '9 jan 2027',
    text: 'Aangekondigde start van de pakketboekingen',
    colors: 'bg-[var(--hajj-accent)] text-[var(--hajj-ink)]',
  },
  {
    value: '6 maanden',
    text: 'Zo lang moet je paspoort minimaal geldig zijn vanaf aankomst',
    colors: 'bg-[var(--hajj-ink)] text-[#FCF9EF]',
  },
];

// "In het kort" next to the list of topics; on a phone below each other.
export default function FaqOverview() {
  return (
    <div className="mt-[clamp(32px,4vw,56px)] flex flex-col gap-12 tracking-normal md:mb-4 md:flex-row md:gap-[72px]">
      <FactCards />
      <TopicList />
    </div>
  );
}

function FactCards() {
  return (
    <div className="md:flex-[1_1_300px]">
      <h3 className={OVERVIEW_TITLE}>In het kort</h3>
      <div className="flex flex-col gap-3.5">
        {FACTS.map(({ value, text, colors }) => (
          <div key={value} className={`${colors} rounded-3xl px-6 py-5 md:px-7 md:py-[26px]`}>
            <p className="text-[30px] leading-[1.1] font-bold tracking-[-0.03em]">{value}</p>
            <p className="mt-3.5 text-[17px] leading-[1.5]">{text}</p>
          </div>
        ))}
      </div>
      <p className="mt-[18px] text-base leading-[1.5] text-[var(--hajj-muted)]">
        Controleer de actuele openingstijden en eventuele wijzigingen altijd in Nusuk.
      </p>
    </div>
  );
}

function TopicList() {
  return (
    <nav aria-labelledby="onderwerpen" className="md:flex-[2_1_300px]">
      <h3 id="onderwerpen" className={OVERVIEW_TITLE}>
        Onderwerpen
      </h3>
      <ul className="border-t border-[#E6DCB9]">
        {CELEBRITY_FAQ_TOPICS.map(({ id, title, questions }) => (
          <li key={id} className="border-b border-[#E6DCB9]">
            <a
              href={`#${faqTopicAnchor(id)}`}
              className={`${FOCUS_RING} flex items-center gap-5 py-4 text-[var(--hajj-ink)] hover:text-[#6A5514] md:py-[22px]`}
            >
              <span className="flex-1 text-[clamp(18px,1.6vw,22px)] leading-[1.3] font-bold tracking-[-0.02em]">
                {title}
              </span>{' '}
              <span className="text-base whitespace-nowrap text-[var(--hajj-muted)]">
                {questions.length} vragen
              </span>
              <ArrowDown
                aria-hidden="true"
                strokeWidth={3}
                className="h-5 w-5 shrink-0 text-[#A9862A]"
              />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
