import AnalyticsDailyChart from './AnalyticsDailyChart';
import AnalyticsDevices from './AnalyticsDevices';
import AnalyticsFormProblems from './AnalyticsFormProblems';
import AnalyticsFunnel from './AnalyticsFunnel';
import AnalyticsKpiTiles from './AnalyticsKpiTiles';
import AnalyticsSources from './AnalyticsSources';
import { AnalyticsEmpty } from './AnalyticsStates';
import AnalyticsStepProgress from './AnalyticsStepProgress';

import type { HajjAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function hasNoActivity(view: HajjAnalyticsView): boolean {
  return view.kpis.visitors === 0 && view.kpis.registrations === 0;
}

// Card #687: every block of the analytics page, top to bottom. Without any visitor only the
// "nothing yet" message shows.
export default function AnalyticsBlocks({ view }: { view: HajjAnalyticsView }) {
  if (hasNoActivity(view)) {
    return <AnalyticsEmpty neverMeasured={view.firstEventAt === null} />;
  }
  return (
    <div className="space-y-6">
      <AnalyticsKpiTiles kpis={view.kpis} />
      <AnalyticsFunnel funnel={view.funnel} />
      <AnalyticsStepProgress progress={view.stepProgress} />
      <AnalyticsDailyChart points={view.daily} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AnalyticsSources rows={view.sources} />
        <AnalyticsDevices rows={view.devices} />
        {view.formProblems.errorCount > 0 && <AnalyticsFormProblems problems={view.formProblems} />}
      </div>
    </div>
  );
}
