import { useTranslations } from 'next-intl';

import { Globe, Link2, MessageCircle, MoreHorizontal, Search, Share2 } from 'lucide-react';

import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjShareRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';
import type { ReactNode } from 'react';

const ICON_CLASS = 'h-5 w-5';

const SOURCE_ICONS: Record<string, ReactNode> = {
  direct: <Link2 className={ICON_CLASS} aria-hidden="true" />,
  whatsapp: <MessageCircle className={ICON_CLASS} aria-hidden="true" />,
  google: <Search className={ICON_CLASS} aria-hidden="true" />,
  social: <Share2 className={ICON_CLASS} aria-hidden="true" />,
  website: <Globe className={ICON_CLASS} aria-hidden="true" />,
  other: <MoreHorizontal className={ICON_CLASS} aria-hidden="true" />,
};

// Card #687: "Herkomst", drawn like "Apparaten": every visitor in exactly one bar, as a share of
// all visitors.
export default function AnalyticsSources({ rows }: { rows: HajjShareRow[] }) {
  const translate = useTranslations('hajj.analytics.sources');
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
              icon={SOURCE_ICONS[row.key]}
            />
          </li>
        ))}
      </ul>
    </AnalyticsBlock>
  );
}
