import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { LABEL } from '../ui/styles';

interface NightsStepperProps {
  nights: number;
  city: string;
  onChange: (nights: number) => void;
}

const STEP_BUTTON =
  'h-full w-12 text-xl font-bold text-gray-900 hover:bg-yellow-50 disabled:cursor-not-allowed disabled:text-gray-400';

export function NightsStepper({ nights, city, onChange }: NightsStepperProps) {
  const translate = useTranslations('trips.create.stays');
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId}>
      <span id={labelId} className={LABEL}>
        {translate('nights')}
      </span>
      <div className="flex h-[46px] items-center justify-between overflow-hidden rounded-lg border border-gray-400 bg-white">
        <button
          type="button"
          disabled={nights <= 0}
          onClick={() => onChange(nights - 1)}
          aria-label={translate('fewerNights', { city })}
          className={STEP_BUTTON}
        >
          −
        </button>
        <output aria-live="polite" className="text-lg font-bold text-gray-900">
          {nights}
        </output>
        <button
          type="button"
          onClick={() => onChange(nights + 1)}
          aria-label={translate('moreNights', { city })}
          className={STEP_BUTTON}
        >
          +
        </button>
      </div>
    </div>
  );
}
