'use client';

import { useTranslations } from 'next-intl';

import {
  HAJJ_REGISTRATION_STATUSES,
  type HajjRegistrationStatus,
  parseRegistrationStatus,
} from '@/lib/services/hajj-dashboard/registration-status';

interface HajjStatusFilterProps {
  value: HajjRegistrationStatus | null;
  onSelect: (status: HajjRegistrationStatus | null) => void;
}

export default function HajjStatusFilter({ value, onSelect }: HajjStatusFilterProps) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="hajj-status" className="text-sm font-medium text-gray-700">
        {translate('filter.status')}
      </label>
      <select
        id="hajj-status"
        value={value ?? ''}
        onChange={(event) => onSelect(parseRegistrationStatus(event.target.value))}
        className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <option value="">{translate('filter.allStatuses')}</option>
        {HAJJ_REGISTRATION_STATUSES.map((status) => (
          <option key={status} value={status}>
            {translate(`status.${status}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
