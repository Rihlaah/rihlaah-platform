'use client';

import {
  EXTRA_CATEGORY_OPTIONS,
  isExtraCategory,
  validateExtraCategory,
} from '@/lib/booking-settings/booking-categories';

import type { ExtraCategory } from '@/lib/booking-settings/booking-categories';

interface ExtraCategorySelectProps {
  value: ExtraCategory | null | undefined;
  onChange: (category: ExtraCategory | undefined) => void;
}

/** Required "Categorie" dropdown for an extra (Card #622), with an inline message while empty. */
export default function ExtraCategorySelect({ value, onChange }: ExtraCategorySelectProps) {
  const errors = validateExtraCategory({ category: value });
  return (
    <div className="space-y-1">
      <select
        aria-label="Categorie"
        value={isExtraCategory(value) ? value : ''}
        onChange={(evt) =>
          onChange(evt.target.value ? (evt.target.value as ExtraCategory) : undefined)
        }
        className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-700"
      >
        <option value="">Kies categorie…</option>
        {EXTRA_CATEGORY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {errors.length > 0 && (
        <p role="alert" className="text-xs text-red-600">
          {errors.join(' ')}
        </p>
      )}
    </div>
  );
}
