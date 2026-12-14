'use client';

import { useId } from 'react';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { useAmendmentText } from '@/hooks/useAmendmentText';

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
  const { translate, locale } = useAmendmentText();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="refund-split-fields">
      <div>
        <FieldLabel htmlFor={`${id}-online`}>{translate('credit.online')}</FieldLabel>
        <TextInput
          id={`${id}-online`}
          inputMode="decimal"
          dir="ltr"
          value={value.online}
          placeholder="0"
          onChange={(event) => onChange({ ...value, online: event.target.value })}
        />
        {maxOnline !== null && (
          <p className="mt-1 text-xs text-gray-500">
            {translate('credit.maxOnline', { amount: formatEuro(maxOnline, locale) })}
          </p>
        )}
      </div>
      <div>
        <FieldLabel htmlFor={`${id}-cash`}>{translate('credit.cash')}</FieldLabel>
        <TextInput
          id={`${id}-cash`}
          inputMode="decimal"
          dir="ltr"
          value={value.cash}
          placeholder="0"
          onChange={(event) => onChange({ ...value, cash: event.target.value })}
        />
      </div>
    </div>
  );
}
