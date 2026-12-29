'use client';

import { useTranslations } from 'next-intl';

import { APP_STATUSES, appStatusLabel, type AppStatusTotals } from '@/lib/helpers/app-status';

import type { AppStatus } from '@/lib/types/app-access';

interface AppStatusFilterProps {
  totals: AppStatusTotals;
  selected: AppStatus | null;
  onChange: (status: AppStatus | null) => void;
}

/** Card #827: the totals of the whole trip; a click shows only those pilgrims, another one all. */
export default function AppStatusFilter({ totals, selected, onChange }: AppStatusFilterProps) {
  const translate = useTranslations('pilgrims.appStatus');
  return (
    <div role="group" aria-label={translate('title')} className="mb-4 flex flex-wrap gap-2">
      {APP_STATUSES.map((status) => {
        const isSelected = status === selected;
        return (
          <button
            key={status}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(isSelected ? null : status)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              isSelected
                ? 'border-yellow-400 bg-yellow-50 font-semibold text-gray-900'
                : 'border-gray-300 text-gray-700 hover:border-gray-400'
            }`}
          >
            {appStatusLabel(status, translate)}: {totals[status]}
          </button>
        );
      })}
    </div>
  );
}
