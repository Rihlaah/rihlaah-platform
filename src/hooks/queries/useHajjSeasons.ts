'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { requestHajjSeasons } from '@/lib/repositories/hajj-season-admin-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type {
  HajjPriceMailResult,
  HajjSeasonDetail,
  HajjSeasonFormValues,
  HajjSeasonListItem,
} from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: the organisation's Hajj seasons. A season holds contact details of the organisation
// and decides what visitors see, so lists and details are refetched whenever a page opens.

const SEASONS_API = '/api/organizer/hajj/seasons';

export type HajjSeasonStatusAction = 'publish' | 'unpublish';

function seasonUrl(seasonId: string): string {
  return `${SEASONS_API}/${encodeURIComponent(seasonId)}`;
}

export function useHajjSeasonList() {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.seasonList(organizationId),
    queryFn: async () =>
      (await requestHajjSeasons<{ seasons: HajjSeasonListItem[] }>(SEASONS_API)).seasons,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    retry: false,
  });
}

export function useHajjSeason(seasonId: string) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.seasonDetail(organizationId, seasonId),
    queryFn: async () =>
      (await requestHajjSeasons<{ season: HajjSeasonDetail }>(seasonUrl(seasonId))).season,
    enabled: seasonId !== '',
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    retry: false,
  });
}

function useSeasonCacheUpdate() {
  const queryClient = useQueryClient();
  const organizationId = getCurrentOrganizationId() ?? '';
  return (season: HajjSeasonDetail) => {
    queryClient.setQueryData(
      queryKeys.hajjDashboard.seasonDetail(organizationId, season.id),
      season,
    );
    void queryClient.invalidateQueries({
      queryKey: queryKeys.hajjDashboard.seasonList(organizationId),
    });
  };
}

export function useCreateHajjSeason() {
  const remember = useSeasonCacheUpdate();
  return useMutation({
    mutationFn: async (values: HajjSeasonFormValues) =>
      (
        await requestHajjSeasons<{ season: HajjSeasonDetail }>(SEASONS_API, {
          method: 'POST',
          body: values,
        })
      ).season,
    onSuccess: remember,
  });
}

export function useUpdateHajjSeason(seasonId: string) {
  const remember = useSeasonCacheUpdate();
  return useMutation({
    mutationFn: async (values: HajjSeasonFormValues) =>
      (
        await requestHajjSeasons<{ season: HajjSeasonDetail }>(seasonUrl(seasonId), {
          method: 'PATCH',
          body: values,
        })
      ).season,
    onSuccess: remember,
  });
}

export function useChangeHajjSeasonStatus(seasonId: string) {
  const remember = useSeasonCacheUpdate();
  return useMutation({
    mutationFn: async (action: HajjSeasonStatusAction) =>
      (
        await requestHajjSeasons<{ season: HajjSeasonDetail }>(`${seasonUrl(seasonId)}/${action}`, {
          method: 'POST',
        })
      ).season,
    onSuccess: remember,
  });
}

/** Card #764: the registrations of the season go too, so every Hajj screen is read again. */
export function useDeleteHajjSeason(seasonId: string) {
  const queryClient = useQueryClient();
  const organizationId = getCurrentOrganizationId() ?? '';
  return useMutation({
    mutationFn: () =>
      requestHajjSeasons<{ deleted: true }>(seasonUrl(seasonId), { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({
        queryKey: queryKeys.hajjDashboard.seasonDetail(organizationId, seasonId),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
    },
  });
}

/**
 * Card #764: mails everyone who waits for the prices. A request sends what fits in its time; the rest
 * follows while mails still go out, so an address that keeps failing does not repeat for ever.
 */
export function useMailHajjPrices(seasonId: string) {
  const queryClient = useQueryClient();
  const organizationId = getCurrentOrganizationId() ?? '';
  const sendBatch = () =>
    requestHajjSeasons<HajjPriceMailResult>(`${seasonUrl(seasonId)}/price-mail`, {
      method: 'POST',
    });
  return useMutation({
    mutationFn: async () => {
      let batch = await sendBatch();
      let sent = batch.sent;
      while (batch.waiting > batch.failed && batch.sent > 0) {
        batch = await sendBatch();
        sent += batch.sent;
      }
      return { sent, waiting: batch.waiting };
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.hajjDashboard.seasonDetail(organizationId, seasonId),
      }),
  });
}
