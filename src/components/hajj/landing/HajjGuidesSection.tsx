import { useTranslations } from 'next-intl';

import {
  LIST_CARD,
  LIST_SECTION_TITLE,
  PAGE_CONTAINER,
  SECTION_SPACING,
} from '@/lib/utils/hajj-landing-styles';

import type { HajjTeamGuide } from '@/lib/types/hajj';

// UC-PLAT-922: the guides of the season ("Begeleiders en ervaringen"), as the organisation wrote
// them. The texts are typed, so each one chooses its own direction.

const PORTRAIT =
  'mb-4 size-24 overflow-hidden rounded-full bg-[var(--hajj-surface-deep)] text-[var(--hajj-muted)]';

function Silhouette() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className="size-full">
      <path d="M16 120c0-30 20-42 44-42s44 12 44 42z" fill="currentColor" />
      <circle cx="60" cy="46" r="25" fill="currentColor" />
    </svg>
  );
}

function GuideCard({ guide }: { guide: HajjTeamGuide }) {
  const translate = useTranslations('hajj.public.landing.team');
  return (
    <li className={LIST_CARD}>
      <div className={PORTRAIT}>
        {guide.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- any https address the organiser stored
          <img
            src={guide.photo}
            alt={translate('photoAlt', { name: guide.name })}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <Silhouette />
        )}
      </div>
      <h3 dir="auto" className="text-xl font-bold text-[var(--hajj-ink)]">
        {guide.name}
      </h3>
      <p dir="auto" className="text-sm font-semibold text-[var(--hajj-accent-dark)]">
        {guide.role}
      </p>
      {guide.text && (
        <p dir="auto" className="mt-2">
          {guide.text}
        </p>
      )}
      {guide.languages && (
        <p className="mt-2 text-sm">
          <span>{translate('speaks')}</span> <bdi dir="auto">{guide.languages}</bdi>
        </p>
      )}
    </li>
  );
}

export default function HajjGuidesSection({ guides }: { guides: HajjTeamGuide[] }) {
  const translate = useTranslations('hajj.public.landing.team');
  if (guides.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="hajj-guides-title" className={SECTION_SPACING}>
      <div className={PAGE_CONTAINER}>
        <h2 id="hajj-guides-title" className={LIST_SECTION_TITLE}>
          {translate('guidesTitle')}
        </h2>
        <p className="mb-8 max-w-3xl text-lg">{translate('guidesIntro')}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {guides.map((guide, index) => (
            <GuideCard key={`${guide.name}-${index}`} guide={guide} />
          ))}
        </ul>
      </div>
    </section>
  );
}
