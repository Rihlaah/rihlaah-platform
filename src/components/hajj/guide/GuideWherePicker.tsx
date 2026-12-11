import { WHERE_AM_I_CHOICES } from '@/lib/services/hajj/guide-state';
import { CHOICE_CARD, FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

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
        className={`text-[18px] ${HEADING_WEIGHT} text-[var(--hajj-ink-page)] [[data-hajj-skin=celebrity]_&]:text-[15px] [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-accent-dark)]`}
      >
        <HajjText formal="Waar bent u nu?" informal="Waar sta je in je voorbereiding?" />
      </p>
      <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pt-1 pb-4 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pt-0 md:pb-0">
        {WHERE_AM_I_CHOICES.map((choice, index) => (
          <button
            key={choice.stepKey}
            type="button"
            onClick={() => onChoose(choice.stepKey)}
            aria-pressed={choice.stepKey === currentKey}
            className={`${FOCUS_RING} ${CHOICE_CARD} flex w-[78%] shrink-0 snap-start flex-col justify-center p-6 text-left transition-colors aria-pressed:ring-2 aria-pressed:ring-[var(--hajj-accent)] md:w-auto [[data-hajj-skin=celebrity]_&]:py-5 [[data-hajj-skin=celebrity]_&]:pr-5 [[data-hajj-skin=celebrity]_&]:pl-6 hover:[[data-hajj-skin=celebrity]_&]:border-[var(--hajj-surface-deep)] aria-pressed:[[data-hajj-skin=celebrity]_&]:border-[var(--hajj-accent)] aria-pressed:[[data-hajj-skin=celebrity]_&]:ring-0 aria-pressed:hover:[[data-hajj-skin=celebrity]_&]:border-[var(--hajj-accent)] md:[[data-hajj-skin=celebrity]_&]:py-[30px] md:[[data-hajj-skin=celebrity]_&]:pl-9`}
          >
            <span
              className={`text-lg leading-[1.1] ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-2xl`}
            >
              {choice.label}
            </span>
            <span className="mt-1 text-base leading-6 text-[var(--hajj-muted)]">
              {hintOf(steps, choice.stepKey, index)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
