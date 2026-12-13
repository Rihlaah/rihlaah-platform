'use client';

import { useId } from 'react';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';

import { FieldLabel, TextInput } from './WizardControls';

export interface RefundSplit {
  online: string;
  cash: string;
}

interface RefundSplitFieldsProps {
  value: RefundSplit;
  onChange: (value: RefundSplit) => void;
  /** Maximum that may go back online (`refundable_online`); null = unknown. */
  maxOnline: number | null;
}

/**
 * The online / cash split of a refund (cards #646 and #648): amounts as typed
 * (euros), validated by the caller (see amendment-credit-form).
 */
export default function RefundSplitFields({ value, onChange, maxOnline }: RefundSplitFieldsProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="refund-split-fields">
      <div>
        <FieldLabel htmlFor={`${id}-online`}>Online terugbetalen (€)</FieldLabel>
        <TextInput
          id={`${id}-online`}
          inputMode="decimal"
          value={value.online}
          placeholder="0"
          onChange={(event) => onChange({ ...value, online: event.target.value })}
        />
        {maxOnline !== null && (
          <p className="mt-1 text-xs text-gray-500">
            Waarvan maximaal {formatEuro(maxOnline)} online terug te betalen
          </p>
        )}
      </div>
      <div>
        <FieldLabel htmlFor={`${id}-cash`}>Contant / per overboeking terugbetaald (€)</FieldLabel>
        <TextInput
          id={`${id}-cash`}
          inputMode="decimal"
          value={value.cash}
          placeholder="0"
          onChange={(event) => onChange({ ...value, cash: event.target.value })}
        />
      </div>
    </div>
  );
}
