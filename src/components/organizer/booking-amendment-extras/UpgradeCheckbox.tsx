'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { useAmendmentText } from '@/hooks/useAmendmentText';

/**
 * Card #812: a hotel upgrade of "Boeking wijzigen" is one checkbox for the whole booking, with the
 * price per person, the persons with a bed and the total.
 */

interface UpgradeCheckboxProps {
  extra: { code: string; name: string; unit_price: number };
  checked: boolean;
  /** No person with a bed is left, so nobody can get it. */
  disabled: boolean;
  summary: { persons: number; total: number };
  onChange: (checked: boolean) => void;
}

export default function UpgradeCheckbox({
  extra,
  checked,
  disabled,
  summary,
  onChange,
}: UpgradeCheckboxProps) {
  const { translate, locale } = useAmendmentText();
  return (
    <label
      className="flex items-start gap-3 rounded-lg border border-gray-200 p-3"
      data-testid={`amendment-upgrade-${extra.code}`}
    >
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block font-medium text-gray-900">
          <bdi>{extra.name}</bdi>
        </span>
        <span className="block text-sm text-gray-600">
          {translate('extrasStep.upgradePrice', {
            price: formatEuro(extra.unit_price, locale),
            count: summary.persons,
            total: formatEuro(summary.total, locale),
          })}
        </span>
      </span>
    </label>
  );
}
