import { Globe, Link2, MessageCircle, MoreHorizontal, Search, Share2 } from 'lucide-react';

import { formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';
import FunnelStepBar from '@/components/analytics/FunnelStepBar';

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
  return (
    <AnalyticsBlock
      title="Herkomst"
      explanation="Waar bezoekers vandaan kwamen. Elke bezoeker telt één keer. ‘Direct’ is zonder verwijzing, zoals een link die in de WhatsApp-app of een andere app is geopend."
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
              icon={SOURCE_ICONS[row.key]}
            />
          </li>
        ))}
      </ul>
    </AnalyticsBlock>
  );
}
