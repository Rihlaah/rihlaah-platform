'use client';

import { CARD } from '@/lib/utils/hajj-guide-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { PhaseProgress } from '@/lib/services/hajj/guide-state';

interface GuidePhaseBarProps {
  phases: PhaseProgress[];
  phaseLabels: string[];
  stepNumber: number;
  stepCount: number;
}

// One soft bar with three labelled segments, each filled by the DONE steps of its phase, and
// "Stap n van N" at the right (under the bar on phones).
export default function GuidePhaseBar({
  phases,
  phaseLabels,
  stepNumber,
  stepCount,
}: GuidePhaseBarProps) {
  const copy = useHajjCopy();
  return (
    <div
      className={`${CARD} flex flex-col gap-3 px-5 py-4 md:flex-row md:items-end md:gap-6`}
      role="group"
      aria-label={copy('guide.progress.label')}
    >
      <div className="grid flex-1 grid-cols-3 gap-3 md:gap-4">
        {phases.map((phase, index) => (
          <PhaseSegment key={phase.phase} phase={phase} label={phaseLabels[index]} />
        ))}
      </div>
      <p
        className="text-center text-sm font-medium text-[var(--hajj-accent-dark)] md:pb-px md:text-end md:whitespace-nowrap"
        aria-live="polite"
      >
        {copy('guide.progress.step', { number: stepNumber, count: stepCount })}
      </p>
    </div>
  );
}

function PhaseSegment({ phase, label }: { phase: PhaseProgress; label: string | undefined }) {
  const percentage = phase.total === 0 ? 0 : Math.round((phase.done / phase.total) * 100);
  return (
    <div className="flex min-w-0 flex-col justify-end">
      <p className="mb-1.5 text-[11px] leading-tight text-[var(--hajj-ink)] md:text-sm">{label}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--hajj-surface-deep)]">
        <div
          className="h-full rounded-full bg-[var(--hajj-accent)] transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
