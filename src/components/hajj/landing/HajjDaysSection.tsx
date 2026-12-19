import { useTranslations } from 'next-intl';

import { PAGE_CONTAINER, SECTION_SPACING } from '@/lib/utils/hajj-landing-styles';

// Card #763: "De dagen van de hadj", the optional season feature `dates`. Day numbers and names
// only: the dates follow the moon sighting, so none is printed.

const DAY_NUMBERS = [1, 2, 3, 4, 5, 6] as const;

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

export default function HajjDaysSection() {
  const translate = useTranslations('hajj.public.landing');
  return (
    <section aria-labelledby="hajj-days-title" className={SECTION_SPACING}>
      <div className={PAGE_CONTAINER}>
        <h2 id="hajj-days-title" className="mb-3 text-3xl font-bold text-[var(--hajj-ink-page)]">
          {translate('days.title')}
        </h2>
        <p className="mb-8 max-w-3xl text-lg">{translate('days.intro')}</p>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DAY_NUMBERS.map((number) => {
            const day = dayText(translate, number);
            return (
              <li
                key={number}
                className="rounded-2xl border border-[var(--hajj-line)] bg-[var(--hajj-surface)] p-6"
              >
                <p className="text-sm font-semibold text-[var(--hajj-accent-dark)]">
                  {translate('days.day', { number })} · {day.when}
                </p>
                <h3 className="mt-1 text-xl font-bold text-[var(--hajj-ink)]">{day.name}</h3>
                <p className="mt-2">{day.text}</p>
              </li>
            );
          })}
        </ol>
        <p className="mt-6 text-sm">{translate('days.note')}</p>
      </div>
    </section>
  );
}
