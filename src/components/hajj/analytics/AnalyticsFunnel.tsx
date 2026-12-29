import { useTranslations } from 'next-intl';

import { Camera, Eye, FileText, IdCard, ListChecks, MousePointerClick, Send } from 'lucide-react';

import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import FunnelStepDropOff from '@/components/analytics/FunnelStepDropOff';
import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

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

type StepLabel = (row: Pick<HajjFunnelRow, 'key' | 'label'>) => string;

// The funnel steps are known by their key; a key this page does not know shows the server's label.
function useStepLabel(): StepLabel {
  const translate = useTranslations('hajj.analytics.funnel.steps');
  return (row) => (translate.has(row.key) ? translate(row.key) : row.label);
}

function FunnelListItem({
  row,
  nextRow,
  stepLabel,
}: {
  row: HajjFunnelRow;
  nextRow: HajjFunnelRow | undefined;
  stepLabel: StepLabel;
}) {
  const format = useHajjAnalyticsFormat();
  const nextDropPercent = nextRow?.dropPercentFromPrevious ?? 0;
  return (
    <li className="relative flex w-full flex-col items-stretch">
      <FunnelStepBar
        label={stepLabel(row)}
        countText={format.visitors(row.visitors)}
        percentage={row.percentOfVisitors}
        percentageText={format.percent(row.percentOfVisitors)}
        icon={stepIcon(row.key)}
      />
      {nextRow && (
        <FunnelStepDropOff
          dropPercent={nextDropPercent}
          dropText={`-${format.percent(nextDropPercent)}`}
        />
      )}
    </li>
  );
}

function BiggestDrop({ funnel, stepLabel }: { funnel: HajjFunnelView; stepLabel: StepLabel }) {
  const translate = useTranslations('hajj.analytics.funnel');
  const { biggestDrop } = funnel;
  if (!biggestDrop) {
    return null;
  }
  const named = (label: string) => {
    const row = funnel.rows.find((candidate) => candidate.label === label);
    return row ? stepLabel(row) : label;
  };
  return (
    <p className="mt-5 rounded-lg bg-red-50 p-3 text-base text-red-900">
      {translate('biggestDrop', {
        from: named(biggestDrop.fromLabel),
        to: named(biggestDrop.toLabel),
      })}
    </p>
  );
}

// Card #687: "Aanmeldfunnel": how many visitors reached each point of the sign-up, drawn like
// the booking funnel of the bookings analytics page.
export default function AnalyticsFunnel({ funnel }: { funnel: HajjFunnelView }) {
  const translate = useTranslations('hajj.analytics.funnel');
  const stepLabel = useStepLabel();
  return (
    <AnalyticsBlock title={translate('title')} explanation={translate('explanation')}>
      <ol className="w-full max-w-full">
        {funnel.rows.map((row, index) => (
          <FunnelListItem
            key={row.key}
            row={row}
            nextRow={funnel.rows[index + 1]}
            stepLabel={stepLabel}
          />
        ))}
      </ol>
      <BiggestDrop funnel={funnel} stepLabel={stepLabel} />
    </AnalyticsBlock>
  );
}
