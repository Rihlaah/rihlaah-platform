import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

import type { HajjStepNeed } from '@/lib/types/hajj';

interface StepNeedsProps {
  stepKey: string;
  needs: HajjStepNeed[];
  checks: Record<string, boolean>;
  onToggle: (checkKey: string) => void;
}

// "Dit heeft u nodig": every item can be ticked off; the ticks are remembered.
export default function StepNeeds({ stepKey, needs, checks, onToggle }: StepNeedsProps) {
  if (needs.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={`needs-${stepKey}`}>
      <h4
        id={`needs-${stepKey}`}
        className={`${HEADING_WEIGHT} mb-2 text-base text-[var(--hajj-ink)]`}
      >
        Dit heeft u nodig
      </h4>
      <ul className="flex flex-col gap-1">
        {needs.map((need, index) => {
          const checkKey = `${stepKey}:${index}`;
          return (
            <li key={checkKey}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-1 py-2 hover:bg-[var(--hajj-surface)]">
                <input
                  type="checkbox"
                  checked={!!checks[checkKey]}
                  onChange={() => onToggle(checkKey)}
                  className={`${FOCUS_RING} mt-0.5 h-5 w-5 shrink-0 accent-[var(--hajj-accent)]`}
                />
                <span className="text-[15px] leading-snug">
                  <strong className="font-bold text-[var(--hajj-ink)]">{need.term}</strong>
                  {': '}
                  {need.text}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
