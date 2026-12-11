'use client';

import {
  type AnalyticsPeriodKey,
  isPeriodKey,
  PERIOD_KEYS,
  PERIOD_LABELS,
} from '@/lib/services/hajj-analytics-dashboard/analytics-period';
import HajjSeasonPicker from '@/components/hajj/dashboard/HajjSeasonPicker';

import type { AnalyticsUrlState } from '@/lib/services/hajj-analytics-dashboard/analytics-url';
import type { HajjDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const FIELD_CLASS =
  'rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';

interface AnalyticsFilterBarProps {
  seasons: HajjDashboardSeason[];
  selectedSlug: string;
  state: AnalyticsUrlState;
  onChange: (next: AnalyticsUrlState) => void;
}

function PeriodSelect({
  value,
  onChange,
}: {
  value: AnalyticsPeriodKey;
  onChange: (key: AnalyticsPeriodKey) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="hajj-analytics-period" className="text-sm font-medium text-gray-700">
        Periode
      </label>
      <select
        id="hajj-analytics-period"
        value={value}
        onChange={(event) => isPeriodKey(event.target.value) && onChange(event.target.value)}
        className={FIELD_CLASS}
      >
        {PERIOD_KEYS.map((key) => (
          <option key={key} value={key}>
            {PERIOD_LABELS[key]}
          </option>
        ))}
      </select>
    </div>
  );
}

function CustomDates({
  state,
  onChange,
}: {
  state: AnalyticsUrlState;
  onChange: (next: AnalyticsUrlState) => void;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="hajj-analytics-from" className="text-sm font-medium text-gray-700">
          Van
        </label>
        <input
          id="hajj-analytics-from"
          type="date"
          value={state.customFrom}
          onChange={(event) => onChange({ ...state, customFrom: event.target.value })}
          className={FIELD_CLASS}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="hajj-analytics-to" className="text-sm font-medium text-gray-700">
          Tot en met
        </label>
        <input
          id="hajj-analytics-to"
          type="date"
          value={state.customTo}
          onChange={(event) => onChange({ ...state, customTo: event.target.value })}
          className={FIELD_CLASS}
        />
      </div>
    </div>
  );
}

// Card #687: season and period. Both live in the URL (the page writes them), so a reload keeps them.
export default function AnalyticsFilterBar({
  seasons,
  selectedSlug,
  state,
  onChange,
}: AnalyticsFilterBarProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
      <HajjSeasonPicker
        seasons={seasons}
        selectedSlug={selectedSlug}
        onSelect={(slug) => onChange({ ...state, season: slug })}
      />
      <PeriodSelect value={state.period} onChange={(period) => onChange({ ...state, period })} />
      {state.period === 'custom' && <CustomDates state={state} onChange={onChange} />}
    </div>
  );
}
