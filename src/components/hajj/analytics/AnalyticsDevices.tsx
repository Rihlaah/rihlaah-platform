import { Monitor, Smartphone, Tablet } from 'lucide-react';

import { formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';
import FunnelStepBar from '@/components/analytics/FunnelStepBar';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjShareRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';
import type { ReactNode } from 'react';

const ICON_CLASS = 'h-5 w-5';

const DEVICE_ICONS: Record<string, ReactNode> = {
  desktop: <Monitor className={ICON_CLASS} aria-hidden="true" />,
  mobile: <Smartphone className={ICON_CLASS} aria-hidden="true" />,
  tablet: <Tablet className={ICON_CLASS} aria-hidden="true" />,
};

// Card #687: "Apparaten", drawn like the device block of the bookings analytics page: every
// visitor in exactly one bar, as a share of all visitors.
export default function AnalyticsDevices({ rows }: { rows: HajjShareRow[] }) {
  return (
    <AnalyticsBlock
      title="Apparaten"
      explanation="Op welk apparaat bezoekers de pagina openden. Elke bezoeker telt één keer."
    >
      <ul className="space-y-4">
        {rows.map((row) => (
          <li key={row.key}>
            <FunnelStepBar
              size="stat"
              label={row.label}
              countText={visitorsText(row.visitors)}
              percentage={row.percent}
              percentageText={formatPercent(row.percent)}
              icon={DEVICE_ICONS[row.key]}
            />
          </li>
        ))}
      </ul>
    </AnalyticsBlock>
  );
}
