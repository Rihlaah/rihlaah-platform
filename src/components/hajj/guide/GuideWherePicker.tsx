import { WHERE_AM_I_CHOICES } from '@/lib/services/hajj/guide-state';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

import type { HajjStep } from '@/lib/types/hajj';

interface GuideWherePickerProps {
  steps: HajjStep[];
  currentKey: string;
  onChoose: (stepKey: string) => void;
}

function hintOf(steps: HajjStep[], stepKey: string, index: number): string | null {
  const step = steps.find((candidate) => candidate.key === stepKey);
  if (!step) {
    return null;
  }
  return index === 0 ? `Start bij stap ${step.number}` : `Ga naar stap ${step.number}`;
}

// "Waar bent u nu?": three cards that jump to step 1 / 4 / 8. Phones scroll them sideways.
export default function GuideWherePicker({ steps, currentKey, onChoose }: GuideWherePickerProps) {
  return (
    <div role="group" aria-labelledby="guide-where-title" className="flex flex-col gap-3">
      <p
        id="guide-where-title"
        className={`text-[15px] ${HEADING_WEIGHT} text-[var(--hajj-accent-dark)]`}
      >
        Waar bent u nu?
      </p>
      <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">
        {WHERE_AM_I_CHOICES.map((choice, index) => (
          <button
            key={choice.stepKey}
            type="button"
            onClick={() => onChoose(choice.stepKey)}
            aria-pressed={choice.stepKey === currentKey}
            className={`${FOCUS_RING} flex min-h-[64px] w-[78%] shrink-0 snap-start flex-col justify-center gap-1 rounded-[15px] border-2 border-transparent bg-white px-5 py-3 text-left shadow-[0_0_40px_4px_rgba(0,0,0,0.05)] transition-colors hover:border-[var(--hajj-line)] aria-pressed:border-[var(--hajj-accent)] md:w-auto`}
          >
            <span className={`text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>
              {choice.label}
            </span>
            <span className="text-sm text-[var(--hajj-accent-dark)]">
              {hintOf(steps, choice.stepKey, index)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
