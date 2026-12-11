'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type { HajjAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

// Card #687: the organiser's Hajj analytics. `from` and `to` are ISO moments; both null is the
// whole season (the server picks the bounds).

const ANALYTICS_URL = '/api/organizer/hajj/analytics';

export interface HajjAnalyticsFilters {
  season: string | null;
  from: string | null;
  to: string | null;
}

function analyticsUrl(filters: HajjAnalyticsFilters): string {
  const params = new URLSearchParams();
  if (filters.season) {
    params.set('season', filters.season);
  }
  if (filters.from && filters.to) {
    params.set('from', filters.from);
    params.set('to', filters.to);
  }
  const query = params.toString();
  return query ? `${ANALYTICS_URL}?${query}` : ANALYTICS_URL;
}

export function useHajjAnalytics(filters: HajjAnalyticsFilters, enabled = true) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.analytics(organizationId, { ...filters }),
    queryFn: () => fetchHajjDashboard<HajjAnalyticsView>(analyticsUrl(filters)),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}
