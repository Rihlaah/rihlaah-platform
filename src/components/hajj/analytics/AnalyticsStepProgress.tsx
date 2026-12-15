import { useTranslations } from 'next-intl';

import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

import AnalyticsBlock from './AnalyticsBlock';
import AnalyticsStepRow from './AnalyticsStepRow';

import type {
  HajjPhaseProgress,
  HajjStepProgressView,
} from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function Legend() {
  const translate = useTranslations('hajj.analytics.progress');
  return (
    <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-700">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-5 rounded-full bg-yellow-500" />
        {translate('opened')}
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-5 rounded-full bg-yellow-700" />
        {translate('completed')}
      </span>
    </p>
  );
}

function PhaseGroup({ phase }: { phase: HajjPhaseProgress }) {
  const translate = useTranslations('hajj.analytics.progress');
  return (
    <div className="mb-6 last:mb-0">
      <h3 className="mb-3 text-base font-semibold text-gray-900">
        {translate('phase', { phase: phase.phase, title: phase.title })}
      </h3>
      <ul className="space-y-4">
        {phase.steps.map((row) => (
          <AnalyticsStepRow key={row.key} row={row} />
        ))}
      </ul>
    </div>
  );
}

function Footnote({ progress }: { progress: HajjStepProgressView }) {
  const translate = useTranslations('hajj.analytics.progress');
  const format = useHajjAnalyticsFormat();
  return (
    <p className="mt-5 border-t border-gray-100 pt-4 text-sm text-gray-600">
      {translate('footnote', {
        count: progress.whereAmIVisitors,
        visitors: format.visitors(progress.alreadyRegisteredVisitors),
      })}
    </p>
  );
}

// Card #687: "Voortgang stappenplan": per step, who opened it and who marked it done.
export default function AnalyticsStepProgress({ progress }: { progress: HajjStepProgressView }) {
  const translate = useTranslations('hajj.analytics.progress');
  return (
    <AnalyticsBlock title={translate('title')} explanation={translate('explanation')}>
      <Legend />
      {progress.phases.map((phase) => (
        <PhaseGroup key={phase.phase} phase={phase} />
      ))}
      <Footnote progress={progress} />
    </AnalyticsBlock>
  );
}
