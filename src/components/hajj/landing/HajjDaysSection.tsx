import { useTranslations } from 'next-intl';

import { PAGE_CONTAINER, SECTION_SPACING } from '@/lib/utils/hajj-landing-styles';

import type { HajjDayContent } from '@/lib/types/hajj';

// Card #763: "De dagen van de hadj", the optional season feature `dates`. Day numbers and names
// only: the dates follow the moon sighting, so none is printed. The organisation's own days
// (UC-PLAT-922) replace the six standard days; their Hijri day follows from their position.

const DAY_NUMBERS = [1, 2, 3, 4, 5, 6] as const;
const FIRST_HIJRI_DAY = 8;
const DAY_CARD = 'rounded-2xl border border-[var(--hajj-line)] bg-[var(--hajj-surface)] p-6';
const DAY_LABEL = 'text-sm font-semibold text-[var(--hajj-accent-dark)]';
const DAY_NAME = 'mt-1 text-xl font-bold text-[var(--hajj-ink)]';

type LandingTranslate = ReturnType<typeof useTranslations>;

function dayText(translate: LandingTranslate, number: (typeof DAY_NUMBERS)[number]) {
  switch (number) {
    case 1:
      return {
        when: translate('days.d1.when'),
        name: translate('days.d1.name'),
        text: translate('days.d1.text'),
      };
    case 2:
      return {
        when: translate('days.d2.when'),
        name: translate('days.d2.name'),
        text: translate('days.d2.text'),
      };
    case 3:
      return {
        when: translate('days.d3.when'),
        name: translate('days.d3.name'),
        text: translate('days.d3.text'),
      };
    case 4:
      return {
        when: translate('days.d4.when'),
        name: translate('days.d4.name'),
        text: translate('days.d4.text'),
      };
    case 5:
      return {
        when: translate('days.d5.when'),
        name: translate('days.d5.name'),
        text: translate('days.d5.text'),
      };
    default:
      return {
        when: translate('days.d6.when'),
        name: translate('days.d6.name'),
        text: translate('days.d6.text'),
      };
  }
}

function StandardDays({ translate }: { translate: LandingTranslate }) {
  return DAY_NUMBERS.map((number) => {
    const day = dayText(translate, number);
    return (
      <li key={number} className={DAY_CARD}>
        <p className={DAY_LABEL}>
          {translate('days.day', { number })} · {day.when}
        </p>
        <h3 className={DAY_NAME}>{day.name}</h3>
        <p className="mt-2">{day.text}</p>
      </li>
    );
  });
}

// Typed by the organisation, so the texts choose their own direction.
function OwnDays({ translate, days }: { translate: LandingTranslate; days: HajjDayContent[] }) {
  return days.map((day, index) => (
    <li key={index} className={DAY_CARD}>
      <p className={DAY_LABEL}>
        {translate('days.day', { number: index + 1 })} ·{' '}
        {translate('days.hijriDay', { day: FIRST_HIJRI_DAY + index })}
      </p>
      <h3 dir="auto" className={DAY_NAME}>
        {day.place}
      </h3>
      <p dir="auto" className="mt-2">
        {day.text}
      </p>
    </li>
  ));
}

interface HajjDaysSectionProps {
  // The organisation's own days; null = the six standard days.
  days: HajjDayContent[] | null;
}

export default function HajjDaysSection({ days }: HajjDaysSectionProps) {
  const translate = useTranslations('hajj.public.landing');
  return (
    <section aria-labelledby="hajj-days-title" className={SECTION_SPACING}>
      <div className={PAGE_CONTAINER}>
        <h2 id="hajj-days-title" className="mb-3 text-3xl font-bold text-[var(--hajj-ink-page)]">
          {translate('days.title')}
        </h2>
        <p className="mb-8 max-w-3xl text-lg">{translate(days ? 'days.ownIntro' : 'days.intro')}</p>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {days ? (
            <OwnDays translate={translate} days={days} />
          ) : (
            <StandardDays translate={translate} />
          )}
        </ol>
        {!days && <p className="mt-6 text-sm">{translate('days.note')}</p>}
      </div>
    </section>
  );
}
