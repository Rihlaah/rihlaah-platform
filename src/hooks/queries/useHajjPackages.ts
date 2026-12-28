'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { requestHajjSeasons } from '@/lib/repositories/hajj-season-admin-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type {
  HajjPackage,
  HajjPackageFormValues,
  HajjPackageList,
} from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: the packages of one season. The registration counts decide what may be deleted, so the
// list is read again whenever the screen opens and after every change, refused ones included.

export interface PackageSave {
  /** Null for a new package. */
  packageId: string | null;
  values: HajjPackageFormValues;
}

function packagesUrl(seasonId: string): string {
  return `/api/organizer/hajj/seasons/${encodeURIComponent(seasonId)}/packages`;
}

function packageUrl(seasonId: string, packageId: string): string {
  return `${packagesUrl(seasonId)}/${encodeURIComponent(packageId)}`;
}

export function useHajjPackages(seasonId: string) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.packageList(organizationId, seasonId),
    queryFn: () => requestHajjSeasons<HajjPackageList>(packagesUrl(seasonId)),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    retry: false,
  });
}

function usePackageListRefresh(seasonId: string) {
  const queryClient = useQueryClient();
  const organizationId = getCurrentOrganizationId() ?? '';
  return () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.hajjDashboard.packageList(organizationId, seasonId),
    });
}

export function useSaveHajjPackage(seasonId: string) {
  const refresh = usePackageListRefresh(seasonId);
  return useMutation({
    mutationFn: ({ packageId, values }: PackageSave) =>
      requestHajjSeasons<{ package: HajjPackage }>(
        packageId ? packageUrl(seasonId, packageId) : packagesUrl(seasonId),
        { method: packageId ? 'PATCH' : 'POST', body: values },
      ),
    onSettled: refresh,
  });
}

export function useSetHajjPackageActive(seasonId: string) {
  const refresh = usePackageListRefresh(seasonId);
  return useMutation({
    mutationFn: ({ packageId, isActive }: { packageId: string; isActive: boolean }) =>
      requestHajjSeasons<{ package: HajjPackage }>(packageUrl(seasonId, packageId), {
        method: 'PATCH',
        body: { isActive },
      }),
    onSettled: refresh,
  });
}

export function useDeleteHajjPackage(seasonId: string) {
  const refresh = usePackageListRefresh(seasonId);
  return useMutation({
    mutationFn: (packageId: string) =>
      requestHajjSeasons<void>(packageUrl(seasonId, packageId), { method: 'DELETE' }),
    onSettled: refresh,
  });
}
