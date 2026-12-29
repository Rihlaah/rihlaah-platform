'use client';

import { useCallback, useMemo } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { resolvePeriodRange } from '@/lib/services/hajj-analytics-dashboard/analytics-period';
import {
  type AnalyticsUrlState,
  buildAnalyticsQuery,
  parseAnalyticsParams,
} from '@/lib/services/hajj-analytics-dashboard/analytics-url';
import { HAJJ_ANALYTICS_PATH } from '@/lib/utils/hajj-dashboard-paths';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjAnalytics } from '@/hooks/queries/useHajjAnalytics';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import AnalyticsContent from './AnalyticsContent';
import { ANALYTICS_PAGE_CLASS } from './AnalyticsStates';

const HTTP_NOT_FOUND = 404;

function useAnalyticsFilters(state: AnalyticsUrlState) {
  const { season, period, customFrom, customTo } = state;
  return useMemo(() => {
    const range = resolvePeriodRange({ period, customFrom, customTo }, new Date());
    // An incomplete custom period reads the whole season (for the season list) and shows a hint.
    const bounds = range.kind === 'range' ? range : { from: null, to: null };
    return {
      filters: { season, from: bounds.from, to: bounds.to },
      invalid: range.kind === 'invalid',
    };
  }, [season, period, customFrom, customTo]);
}

// Card #687: the organiser's Hajj analytics: season and period in the URL, then the blocks.
export default function HajjAnalyticsPage() {
  useDashboardGuard();
  const translate = useTranslations('hajj.analytics');
  const router = useRouter();
  const state = parseAnalyticsParams(useSearchParams());
  const { filters, invalid } = useAnalyticsFilters(state);
  const { data, isPending, isFetching, error, refetch } = useHajjAnalytics(filters);
  const change = useCallback(
    (next: AnalyticsUrlState) => {
      const query = buildAnalyticsQuery(next);
      router.replace(query ? `${HAJJ_ANALYTICS_PATH}?${query}` : HAJJ_ANALYTICS_PATH);
    },
    [router],
  );

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  return (
    <div className={ANALYTICS_PAGE_CLASS}>
      <PageTitle title={translate('title')} />
      <AnalyticsContent
        data={data}
        isPending={isPending}
        isFetching={isFetching}
        invalidPeriod={invalid}
        state={state}
        onChange={change}
        onRetry={() => void refetch()}
      />
    </div>
  );
}
