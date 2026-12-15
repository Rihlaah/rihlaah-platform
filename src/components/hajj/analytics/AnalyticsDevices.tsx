import { useTranslations } from 'next-intl';

import { Monitor, Smartphone, Tablet } from 'lucide-react';

import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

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
  const translate = useTranslations('hajj.analytics.devices');
  const format = useHajjAnalyticsFormat();
  return (
    <AnalyticsBlock title={translate('title')} explanation={translate('explanation')}>
      <ul className="space-y-4">
        {rows.map((row) => (
          <li key={row.key}>
            <FunnelStepBar
              size="stat"
              label={translate.has(`names.${row.key}`) ? translate(`names.${row.key}`) : row.label}
              countText={format.visitors(row.visitors)}
              percentage={row.percent}
              percentageText={format.percent(row.percent)}
              icon={DEVICE_ICONS[row.key]}
            />
          </li>
        ))}
      </ul>
    </AnalyticsBlock>
  );
}
