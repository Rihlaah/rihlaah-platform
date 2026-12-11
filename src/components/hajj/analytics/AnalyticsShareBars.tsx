import { formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBar from './AnalyticsBar';
import AnalyticsBlock from './AnalyticsBlock';

import type { HajjShareRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

interface AnalyticsShareBarsProps {
  title: string;
  explanation: string;
  rows: HajjShareRow[];
}

// Card #687: "Herkomst" and "Apparaten": every visitor in exactly one bar, as a share of all visitors.
export default function AnalyticsShareBars({ title, explanation, rows }: AnalyticsShareBarsProps) {
  return (
    <AnalyticsBlock title={title} explanation={explanation}>
      {rows.length === 0 ? (
        <p className="text-base text-gray-600">Nog geen gegevens in deze periode.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => (
            <li key={row.key}>
              <AnalyticsBar
                label={row.label}
                valueText={`${visitorsText(row.visitors)} · ${formatPercent(row.percent)}`}
                percent={row.percent}
              />
            </li>
          ))}
        </ul>
      )}
    </AnalyticsBlock>
  );
}
