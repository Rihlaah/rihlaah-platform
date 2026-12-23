'use client';

import { useTranslations } from 'next-intl';

import {
  hasFixedMaxPerPerson,
  resolveMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';

import type {
  ExtraLimitFields,
  ExtraMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';

const UNLIMITED = 'unlimited';

interface ExtraMaxPerPersonSelectProps {
  extra: ExtraLimitFields;
  onChange: (maximum: ExtraMaxPerPerson) => void;
}

/** "Maximaal per persoon" of an extra (card #795): 1 or unlimited. */
export default function ExtraMaxPerPersonSelect({ extra, onChange }: ExtraMaxPerPersonSelectProps) {
  const translate = useTranslations('trips.categories.ui');
  const fixed = hasFixedMaxPerPerson(extra);
  return (
    <div className="space-y-1">
      <select
        aria-label={translate('maxPerPerson')}
        value={resolveMaxPerPerson(extra) ?? UNLIMITED}
        onChange={(event) => onChange(event.target.value === UNLIMITED ? null : 1)}
        disabled={fixed}
        className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-700 disabled:bg-gray-100 disabled:text-gray-500"
      >
        <option value="1">1</option>
        <option value={UNLIMITED}>{translate('unlimited')}</option>
      </select>
      {fixed && <p className="text-xs text-gray-600">{translate('maxPerPersonFixed')}</p>}
    </div>
  );
}
