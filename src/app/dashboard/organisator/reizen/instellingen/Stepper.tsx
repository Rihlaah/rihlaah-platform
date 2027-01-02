'use client';

import { useTranslations } from 'next-intl';

import { Minus, Plus } from 'lucide-react';

const STEP_BUTTON_CLASS =
  'flex h-14 w-14 shrink-0 items-center justify-center text-gray-900 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-yellow-500 focus-visible:outline-none focus-visible:ring-inset disabled:opacity-40';

interface StepperProps {
  /** Names the - and + buttons. */
  label: string;
  disabled: boolean;
  invalid?: boolean;
  onStep: (direction: 1 | -1) => void;
  /** The value between the buttons. */
  children: React.ReactNode;
}

export default function Stepper({ label, disabled, invalid, onStep, children }: StepperProps) {
  const translate = useTranslations('trips.settings');
  return (
    <div
      dir="ltr"
      className={`flex items-stretch overflow-hidden rounded-lg border ${
        invalid ? 'border-red-500' : 'border-gray-400'
      }`}
    >
      <button
        type="button"
        onClick={() => onStep(-1)}
        disabled={disabled}
        aria-label={translate('decrease', { label })}
        className={STEP_BUTTON_CLASS}
      >
        <Minus aria-hidden className="h-4 w-4" strokeWidth={3} />
      </button>
      <div className="flex w-28 items-center justify-center border-x border-gray-300 font-bold text-gray-900">
        {children}
      </div>
      <button
        type="button"
        onClick={() => onStep(1)}
        disabled={disabled}
        aria-label={translate('increase', { label })}
        className={STEP_BUTTON_CLASS}
      >
        <Plus aria-hidden className="h-4 w-4" strokeWidth={3} />
      </button>
    </div>
  );
}
