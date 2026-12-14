'use client';

import {
  BLOCK_HEADING,
  GOLD_CHECKBOX,
  ROW_CARD_CHECKABLE,
  ROW_TEXT,
  ROW_TITLE,
} from '@/lib/utils/hajj-guide-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

import type { HajjStepNeed } from '@/lib/types/hajj';

interface StepNeedsProps {
  stepKey: string;
  needs: HajjStepNeed[];
  checks: Record<string, boolean>;
  onToggle: (checkKey: string) => void;
}

// "Dit heeft u nodig": one booking row per item (term and one line left). The check box inside
// each card ticks it off; the ticks are remembered.
export default function StepNeeds({ stepKey, needs, checks, onToggle }: StepNeedsProps) {
  if (needs.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={`needs-${stepKey}`}>
      <h4 id={`needs-${stepKey}`} className={`${BLOCK_HEADING} mb-3`}>
        <HajjText id="guide.card.needsTitle" />
      </h4>
      <ul className="flex flex-col gap-4">
        {needs.map((need, index) => {
          const checkKey = `${stepKey}:${index}`;
          return (
            <li key={checkKey}>
              <label className={`${ROW_CARD_CHECKABLE} min-h-11`}>
                <input
                  type="checkbox"
                  checked={!!checks[checkKey]}
                  onChange={() => onToggle(checkKey)}
                  className={`${GOLD_CHECKBOX} order-last ms-auto`}
                />
                <span className="min-w-0">
                  <strong dir="auto" className={ROW_TITLE}>
                    {need.term}
                  </strong>
                  <span dir="auto" className={ROW_TEXT}>
                    {need.text}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
