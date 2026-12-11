import { Camera, Eye, FileText, IdCard, ListChecks, MousePointerClick, Send } from 'lucide-react';

import { formatPercent, visitorsText } from '@/lib/utils/hajj-analytics-format';
import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import FunnelStepDropOff from '@/components/analytics/FunnelStepDropOff';

import AnalyticsBlock from './AnalyticsBlock';

import type {
  HajjFunnelRow,
  HajjFunnelView,
} from '@/lib/services/hajj-analytics-dashboard/analytics-types';
import type { ReactNode } from 'react';

const ICON_CLASS = 'h-5 w-5';

const STEP_ICONS: Record<string, ReactNode> = {
  page: <Eye className={ICON_CLASS} aria-hidden="true" />,
  'first-step': <ListChecks className={ICON_CLASS} aria-hidden="true" />,
  form: <FileText className={ICON_CLASS} aria-hidden="true" />,
  photo: <Camera className={ICON_CLASS} aria-hidden="true" />,
  passport: <IdCard className={ICON_CLASS} aria-hidden="true" />,
  sent: <Send className={ICON_CLASS} aria-hidden="true" />,
};

function stepIcon(key: string): ReactNode {
  return STEP_ICONS[key] ?? <MousePointerClick className={ICON_CLASS} aria-hidden="true" />;
}

function FunnelListItem({
  row,
  nextRow,
}: {
  row: HajjFunnelRow;
  nextRow: HajjFunnelRow | undefined;
}) {
  const nextDropPercent = nextRow?.dropPercentFromPrevious ?? 0;
  return (
    <li className="relative flex w-full flex-col items-stretch">
      <FunnelStepBar
        label={row.label}
        countText={visitorsText(row.visitors)}
        percentage={row.percentOfVisitors}
        percentageText={formatPercent(row.percentOfVisitors)}
        icon={stepIcon(row.key)}
      />
      {nextRow && (
        <FunnelStepDropOff
          dropPercent={nextDropPercent}
          dropText={`-${formatPercent(nextDropPercent)}`}
        />
      )}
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

// Card #687: "Aanmeldfunnel": how many visitors reached each point of the sign-up, drawn like
// the booking funnel of the bookings analytics page.
export default function AnalyticsFunnel({ funnel }: { funnel: HajjFunnelView }) {
  return (
    <AnalyticsBlock
      title="Aanmeldfunnel"
      explanation="Elke balk laat zien hoeveel bezoekers dit punt bereikten. Een bezoeker telt één keer, ook als hij later terugkomt. ‘Stappenplan bekeken’ telt bezoekers die tot het stappenplan zijn gescrold."
    >
      <ol className="w-full max-w-full">
        {funnel.rows.map((row, index) => (
          <FunnelListItem key={row.key} row={row} nextRow={funnel.rows[index + 1]} />
        ))}
      </ol>
      {funnel.biggestDrop && <BiggestDrop drop={funnel.biggestDrop} />}
    </AnalyticsBlock>
  );
}
