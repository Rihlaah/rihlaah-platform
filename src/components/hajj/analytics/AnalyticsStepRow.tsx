import { ListChecks } from 'lucide-react';

import { formatCount, formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';
import FunnelStepBar from '@/components/analytics/FunnelStepBar';

import type { HajjStepProgressRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function countText(row: HajjStepProgressRow): string {
  return `${formatCount(row.opened)} geopend · ${formatCount(row.completed)} afgerond`;
}

// Card #687: one step of the guide: "Stap 3 · Titel" in the booking box style. The yellow fill is
// the share that opened the step, the darker band inside it the share that completed it.
export default function AnalyticsStepRow({ row }: { row: HajjStepProgressRow }) {
  return (
    <li>
      <FunnelStepBar
        size="stat"
        label={`Stap ${row.number} · ${row.title}`}
        countText={countText(row)}
        percentage={row.openedPercent}
        innerPercentage={row.completedPercent}
        percentageText={formatPercent(row.openedPercent)}
        icon={<ListChecks className="h-5 w-5" aria-hidden="true" />}
      />
      {row.whereAmIPicks > 0 && (
        <p className="mt-1 text-sm text-gray-500">
          {`${visitorsText(row.whereAmIPicks)} kozen hier bij ‘Waar bent u nu?’.`}
        </p>
      )}
    </li>
  );
}
