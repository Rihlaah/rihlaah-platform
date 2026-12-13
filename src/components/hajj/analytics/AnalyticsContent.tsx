import AnalyticsBlocks from './AnalyticsBlocks';
import AnalyticsFilterBar from './AnalyticsFilterBar';
import {
  AnalyticsError,
  AnalyticsLoading,
  AnalyticsNoSeason,
  AnalyticsPeriodHint,
} from './AnalyticsStates';

import type { HajjAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';
import type { AnalyticsUrlState } from '@/lib/services/hajj-analytics-dashboard/analytics-url';

interface AnalyticsContentProps {
  data: HajjAnalyticsView | undefined;
  isPending: boolean;
  isFetching: boolean;
  /** An incomplete custom period: the blocks give way to a hint. */
  invalidPeriod: boolean;
  state: AnalyticsUrlState;
  onChange: (next: AnalyticsUrlState) => void;
  onRetry: () => void;
}

function FilteredBlocks({
  data,
  isFetching,
  invalidPeriod,
}: Pick<AnalyticsContentProps, 'isFetching' | 'invalidPeriod'> & { data: HajjAnalyticsView }) {
  if (invalidPeriod) {
    return <AnalyticsPeriodHint />;
  }
  return (
    <div
      aria-busy={isFetching}
      className={isFetching ? 'opacity-60 transition-opacity' : undefined}
    >
      <AnalyticsBlocks view={data} />
    </div>
  );
}

// Card #687: loading, failure, no season, or the filter bar with the blocks below it.
export default function AnalyticsContent({
  data,
  isPending,
  isFetching,
  invalidPeriod,
  state,
  onChange,
  onRetry,
}: AnalyticsContentProps) {
  if (isPending) {
    return <AnalyticsLoading />;
  }
  if (!data) {
    return <AnalyticsError onRetry={onRetry} />;
  }
  if (!data.season) {
    return <AnalyticsNoSeason />;
  }
  return (
    <>
      <AnalyticsFilterBar
        seasons={data.seasons}
        selectedSlug={data.season.slug}
        state={state}
        onChange={onChange}
      />
      <FilteredBlocks data={data} isFetching={isFetching} invalidPeriod={invalidPeriod} />
    </>
  );
}
