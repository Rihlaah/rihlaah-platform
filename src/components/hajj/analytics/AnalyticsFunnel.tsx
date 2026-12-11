import { TrendingDown } from 'lucide-react';

import { formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBar from './AnalyticsBar';
import AnalyticsBlock from './AnalyticsBlock';

import type {
  HajjFunnelRow,
  HajjFunnelView,
} from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function DropLine({ dropPercent }: { dropPercent: number }) {
  return (
    <p className="flex items-center gap-1.5 py-2 pl-1 text-sm font-medium text-red-700">
      <TrendingDown className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>−{formatPercent(dropPercent)} haakt hier af</span>
    </p>
  );
}

function FunnelListItem({ row }: { row: HajjFunnelRow }) {
  const dropPercent = row.dropPercentFromPrevious ?? 0;
  return (
    <li>
      {dropPercent > 0 && <DropLine dropPercent={dropPercent} />}
      <AnalyticsBar
        label={row.label}
        valueText={`${visitorsText(row.visitors)} · ${formatPercent(row.percentOfVisitors)}`}
        percent={row.percentOfVisitors}
      />
    </li>
  );
}

function BiggestDrop({ drop }: { drop: NonNullable<HajjFunnelView['biggestDrop']> }) {
  return (
    <p className="mt-5 rounded-lg bg-red-50 p-3 text-base text-red-900">
      {`De meeste bezoekers haken af tussen ‘${drop.fromLabel}’ en ‘${drop.toLabel}’.`}
    </p>
  );
}

// Card #687: "Aanmeldfunnel": how many visitors reached each point of the sign-up.
export default function AnalyticsFunnel({ funnel }: { funnel: HajjFunnelView }) {
  return (
    <AnalyticsBlock
      title="Aanmeldfunnel"
      explanation="Elke balk laat zien hoeveel bezoekers dit punt bereikten. Een bezoeker telt één keer, ook als hij later terugkomt. ‘Stappenplan bekeken’ telt bezoekers die tot het stappenplan zijn gescrold."
    >
      <ol className="space-y-1">
        {funnel.rows.map((row) => (
          <FunnelListItem key={row.key} row={row} />
        ))}
      </ol>
      {funnel.biggestDrop && <BiggestDrop drop={funnel.biggestDrop} />}
    </AnalyticsBlock>
  );
}
