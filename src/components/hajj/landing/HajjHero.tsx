import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// "HADJ 2027 · 1 mei – 25 mei 2027 · 1448 AH": all three parts come from the season.
export function buildEyebrow(view: PublicHajjSeasonView): string {
  const { season } = view;
  const dates = formatDutchDateRange(season.expectedStartDate, season.expectedEndDate);
  return `${season.label.toUpperCase()} · ${dates} · ${season.hijriYear} AH`;
}

export default function HajjHero({ view }: { view: PublicHajjSeasonView }) {
  return (
    <section className="bg-[var(--hajj-surface)]">
      <div className={`${PAGE_CONTAINER} pt-10 pb-8 md:pt-16 md:pb-12`}>
        <p className="text-sm font-bold tracking-[0.08em] text-[var(--hajj-accent-dark)] md:text-base">
          {buildEyebrow(view)}
        </p>
        <h1 className="mt-3 max-w-[900px] text-[34px] leading-[1.08] font-bold tracking-[-0.02em] text-[var(--hajj-ink)] md:text-[56px]">
          {view.content.heroTitle}
        </h1>
        <p className="mt-4 max-w-[760px] text-base leading-relaxed md:text-xl md:leading-relaxed">
          {view.content.heroIntro}
        </p>
      </div>
    </section>
  );
}
