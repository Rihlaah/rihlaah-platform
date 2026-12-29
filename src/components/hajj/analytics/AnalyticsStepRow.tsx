import { useTranslations } from 'next-intl';

import { ListChecks } from 'lucide-react';

import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

import type { HajjStepProgressRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

// Card #687: one step of the guide: "Stap 3 · Titel" in the booking box style. The yellow fill is
// the share that opened the step, the darker band inside it the share that completed it.
export default function AnalyticsStepRow({ row }: { row: HajjStepProgressRow }) {
  const translate = useTranslations('hajj.analytics.progress');
  const format = useHajjAnalyticsFormat();
  return (
    <li>
      <FunnelStepBar
        size="stat"
        label={translate('step', { number: row.number, title: row.title })}
        countText={translate('counts', {
          opened: format.count(row.opened),
          completed: format.count(row.completed),
        })}
        percentage={row.openedPercent}
        innerPercentage={row.completedPercent}
        percentageText={format.percent(row.openedPercent)}
        icon={<ListChecks className="h-5 w-5" aria-hidden="true" />}
      />
      {row.whereAmIPicks > 0 && (
        <p className="mt-1 text-sm text-gray-500">
          {translate('picks', { visitors: format.visitors(row.whereAmIPicks) })}
        </p>
      )}
    </li>
  );
}
