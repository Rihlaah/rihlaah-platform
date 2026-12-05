import { BLOCK_HEADING, FOCUS_RING, WHITE_ROW } from '@/lib/utils/hajj-guide-styles';

import type { HajjStepNeed } from '@/lib/types/hajj';

interface StepNeedsProps {
  stepKey: string;
  needs: HajjStepNeed[];
  checks: Record<string, boolean>;
  onToggle: (checkKey: string) => void;
}

// "Dit heeft u nodig": one small white card per item (bold term, one line). The check box inside
// each card ticks it off; the ticks are remembered.
export default function StepNeeds({ stepKey, needs, checks, onToggle }: StepNeedsProps) {
  if (needs.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={`needs-${stepKey}`}>
      <h4 id={`needs-${stepKey}`} className={`${BLOCK_HEADING} mb-3`}>
        Dit heeft u nodig
      </h4>
      <ul className="flex flex-col gap-2.5">
        {needs.map((need, index) => {
          const checkKey = `${stepKey}:${index}`;
          return (
            <li key={checkKey}>
              <label
                className={`${WHITE_ROW} flex min-h-11 cursor-pointer items-start gap-3 px-4 py-3`}
              >
                <input
                  type="checkbox"
                  checked={!!checks[checkKey]}
                  onChange={() => onToggle(checkKey)}
                  className={`${FOCUS_RING} order-last mt-0.5 ml-auto h-5 w-5 shrink-0 accent-[var(--hajj-accent)]`}
                />
                <span className="text-[15px] leading-snug">
                  <strong className="block font-bold text-[var(--hajj-ink)]">{need.term}</strong>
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
