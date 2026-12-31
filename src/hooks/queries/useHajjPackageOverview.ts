'use client';

import { useMutation, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { requestHajjSeasons } from '@/lib/repositories/hajj-season-admin-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type { HajjOverviewEditorRecord } from '@/lib/services/hajj-overview-editor/overview-editor-types';
import type { OverviewBody } from '@/lib/services/hajj-overview-editor/overview-form-values';

// The hotels, flights and prices of one package.

interface OverviewAnswer {
  overview: HajjOverviewEditorRecord;
}

function overviewUrl(seasonId: string, packageId: string): string {
  const season = encodeURIComponent(seasonId);
  return `/api/organizer/hajj/seasons/${season}/packages/${encodeURIComponent(packageId)}/overview`;
}

// The form takes its values from one fresh read, so nothing is cached or read again under it.
export function useHajjPackageOverview(seasonId: string, packageId: string) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.packageOverview(organizationId, seasonId, packageId),
    queryFn: () => requestHajjSeasons<OverviewAnswer>(overviewUrl(seasonId, packageId)),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useSaveHajjPackageOverview(seasonId: string, packageId: string) {
  return useMutation({
    mutationFn: (body: OverviewBody) =>
      requestHajjSeasons<OverviewAnswer>(overviewUrl(seasonId, packageId), {
        method: 'PUT',
        body,
      }),
  });
}
