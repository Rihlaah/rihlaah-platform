import { formatCount, visitorsText } from '@/lib/utils/hajj-analytics-format';

import type { HajjStepProgressRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function TwoShadeBar({ row }: { row: HajjStepProgressRow }) {
  return (
    <div
      aria-hidden="true"
      className="relative mt-1 h-3 w-full overflow-hidden rounded-full bg-gray-100"
    >
      <div
        className="absolute inset-y-0 left-0 bg-yellow-200"
        style={{ width: `${row.openedPercent}%` }}
      />
      <div
        className="absolute inset-y-0 left-0 bg-yellow-600"
        style={{ width: `${row.completedPercent}%` }}
      />
    </div>
  );
}

// Card #687: one step of the guide: "Stap 3 · Titel", a bar with two shades and both numbers as text.
export default function AnalyticsStepRow({ row }: { row: HajjStepProgressRow }) {
  return (
    <li>
      <div className="flex flex-col gap-0.5 text-base sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
        <span className="min-w-0 font-medium break-words text-gray-900">
          {`Stap ${row.number} · ${row.title}`}
        </span>
        <span className="shrink-0 text-gray-700 tabular-nums">
          {`Geopend: ${formatCount(row.opened)} · Afgerond: ${formatCount(row.completed)}`}
        </span>
      </div>
      <TwoShadeBar row={row} />
      {row.whereAmIPicks > 0 && (
        <p className="mt-1 text-sm text-gray-500">
          {`${visitorsText(row.whereAmIPicks)} kozen hier bij ‘Waar bent u nu?’.`}
        </p>
      )}
    </li>
  );
}
