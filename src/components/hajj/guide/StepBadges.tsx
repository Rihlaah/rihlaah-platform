import type { HajjStepPlace } from '@/lib/types/hajj';

const PLACE_LABELS: Record<HajjStepPlace, string> = {
  organization: 'Bij ons',
  nusuk: 'Op Nusuk',
  wait: 'Even wachten',
};

interface StepBadgesProps {
  place: HajjStepPlace;
  durationLabel: string | null;
  organizationName: string;
}

export default function StepBadges({ place, durationLabel, organizationName }: StepBadgesProps) {
  const placeLabel = place === 'organization' ? `Bij ${organizationName}` : PLACE_LABELS[place];
  return (
    <div className="flex flex-wrap gap-2">
      <span className="rounded-full bg-[var(--hajj-ink)] px-3 py-1 text-xs font-bold text-white">
        {placeLabel}
      </span>
      {durationLabel && (
        <span className="rounded-full bg-[var(--hajj-surface-deep)] px-3 py-1 text-xs font-bold text-[var(--hajj-ink)]">
          <span aria-hidden="true">⏱ </span>
          {durationLabel}
        </span>
      )}
    </div>
  );
}
