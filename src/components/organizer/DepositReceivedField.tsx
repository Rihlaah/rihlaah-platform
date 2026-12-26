'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { type DepositPosition, reachesDeposit } from '@/lib/helpers/deposit-threshold';
import { formatCurrency } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

interface DepositReceivedFieldProps {
  /** The deposit that is still open; null: nothing to ask. */
  deposit: DepositPosition | null;
  /** As typed. A payment that reaches the threshold ticks the box, and it cannot be unticked. */
  paymentAmount: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Card #826: "Aanbetaling voldaan" for a cash payment; below the threshold it is up to the organizer. */
export default function DepositReceivedField({
  deposit,
  paymentAmount,
  checked,
  onChange,
}: DepositReceivedFieldProps) {
  const translate = useTranslations('bookings.detail.paymentModal.deposit');
  const locale = useAppLocale();
  const hintId = useId();
  if (!deposit) {
    return null;
  }
  const reached = reachesDeposit(deposit, paymentAmount);
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <p className="mb-2 text-sm text-gray-700">
        {translate('threshold')} <bdi>{formatCurrency(deposit.threshold, locale)}</bdi>
      </p>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={reached || checked}
          disabled={reached}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={hintId}
          className="h-4 w-4 rounded text-yellow-400 focus:ring-yellow-400"
        />
        <span className="font-medium text-gray-800">{translate('received')}</span>
      </label>
      <p id={hintId} className="mt-2 text-xs text-gray-500">
        {translate(reached ? 'reachedHint' : 'belowHint')}
      </p>
    </div>
  );
}
