import type { PhaseProgress } from '@/lib/services/hajj/guide-state';

interface GuidePhaseBarProps {
  phases: PhaseProgress[];
  phaseLabels: string[];
  stepNumber: number;
  stepCount: number;
}

// Three segments, each filled by the DONE steps of its phase, and "Stap n van N".
export default function GuidePhaseBar({
  phases,
  phaseLabels,
  stepNumber,
  stepCount,
}: GuidePhaseBarProps) {
  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Voortgang">
      <p className="text-sm font-medium text-[var(--hajj-ink)]" aria-live="polite">
        Stap {stepNumber} van {stepCount}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {phases.map((phase, index) => (
          <PhaseSegment key={phase.phase} phase={phase} label={phaseLabels[index]} />
        ))}
      </div>
    </div>
  );
}

function PhaseSegment({ phase, label }: { phase: PhaseProgress; label: string | undefined }) {
  const percentage = phase.total === 0 ? 0 : Math.round((phase.done / phase.total) * 100);
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--hajj-surface-deep)]">
        <div
          className="h-full rounded-full bg-[var(--hajj-accent)] transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="mt-1 hidden truncate text-xs text-[var(--hajj-muted)] md:block">{label}</p>
    </div>
  );
}
