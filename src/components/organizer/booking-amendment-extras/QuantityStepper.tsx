'use client';

import { MAX_EXTRA_QUANTITY, stepExtraQuantity } from '@/lib/booking-amendment/extras-matrix';
import { useAmendmentText } from '@/hooks/useAmendmentText';

/** Card #650 round 3: one cell of the extras matrix, "−" value "+" (32px touch targets). */

interface QuantityStepperProps {
  value: number;
  extraName: string;
  personName: string;
  testId: string;
  max?: number;
  onChange: (quantity: number) => void;
}

const BUTTON_CLASSES =
  'flex size-8 shrink-0 items-center justify-center rounded-md text-lg leading-none text-gray-900 hover:bg-yellow-100 focus-visible:ring-2 focus-visible:ring-yellow-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent';

const FILLED_CLASSES = 'border-yellow-300 bg-yellow-50';
const EMPTY_CLASSES = 'border-gray-200 bg-gray-100';

export default function QuantityStepper(props: QuantityStepperProps) {
  const { value, extraName, personName, testId, max = MAX_EXTRA_QUANTITY, onChange } = props;
  const { translate } = useAmendmentText();
  const labelValues = { extra: extraName, person: personName };
  return (
    <div
      data-testid={testId}
      className={`mx-auto flex w-fit items-center rounded-lg border ${value > 0 ? FILLED_CLASSES : EMPTY_CLASSES}`}
    >
      <button
        type="button"
        className={BUTTON_CLASSES}
        disabled={value <= 0}
        aria-label={translate('extrasStep.decrease', labelValues)}
        onClick={() => onChange(stepExtraQuantity(value, -1))}
      >
        <span aria-hidden="true">−</span>
      </button>
      <output
        aria-live="polite"
        aria-label={translate('extrasStep.quantityFor', labelValues)}
        className="min-w-7 text-center font-medium text-gray-900 tabular-nums"
      >
        {value}
      </output>
      <button
        type="button"
        className={BUTTON_CLASSES}
        disabled={value >= max}
        aria-label={translate('extrasStep.increase', labelValues)}
        onClick={() => onChange(stepExtraQuantity(value, 1, max))}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
