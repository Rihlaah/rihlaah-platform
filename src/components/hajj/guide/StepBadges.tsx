'use client';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { HajjStepPlace } from '@/lib/types/hajj';

const PLACE_KEYS = {
  nusuk: 'guide.badges.nusuk',
  wait: 'guide.badges.wait',
} as const satisfies Record<Exclude<HajjStepPlace, 'organization'>, string>;

interface StepBadgesProps {
  place: HajjStepPlace;
  durationLabel: string | null;
  organizationName: string;
}

export default function StepBadges({ place, durationLabel, organizationName }: StepBadgesProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  const placeLabel =
    place === 'organization'
      ? copy('guide.badges.organization', { name: isolateLeftToRight(organizationName, locale) })
      : copy(PLACE_KEYS[place]);
  return (
    <div className="flex flex-wrap gap-2">
      <span className="rounded-full bg-[var(--hajj-surface-deep)] px-3 py-1 text-xs font-medium text-[var(--hajj-ink)]">
        {placeLabel}
      </span>
      {durationLabel && (
        <span
          dir="auto"
          className="rounded-full bg-[var(--hajj-surface-deep)] px-3 py-1 text-xs font-medium text-[var(--hajj-ink)]"
        >
          <span aria-hidden="true">⏱ </span>
          {durationLabel}
        </span>
      )}
    </div>
  );
}
