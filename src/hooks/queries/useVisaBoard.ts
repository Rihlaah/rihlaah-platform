'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { visaService } from '@/lib/repositories/visa-repository';

import type { SetTripPilgrimVisaStatusInput } from '@/lib/types/visa-board';

/** Visa board rows of an organization's upcoming trips. Volatile (cron + other organizers). */
export function useVisaBoard(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.visaBoard.byOrganization(organizationId ?? ''),
    queryFn: () => visaService.getBoardByOrganizationId(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Visa board rows of one pilgrim (one per upcoming trip). Volatile. */
export function useVisaBoardForPilgrim(pilgrimId: string | null) {
  return useQuery({
    queryKey: queryKeys.visaBoard.byPilgrim(pilgrimId ?? ''),
    queryFn: () => visaService.getBoardByPilgrimId(pilgrimId as string),
    enabled: !!pilgrimId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/**
 * Move a trip pilgrim to another visa status. Invalidates on settle (also
 * after a VISA_STATUS_CHANGED_ELSEWHERE conflict) so the board refetches;
 * approving can resolve alerts and create visas server-side.
 */
export function useSetTripPilgrimVisaStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SetTripPilgrimVisaStatusInput) =>
      visaService.setTripPilgrimVisaStatus(input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.visaBoard.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.alerts.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.pilgrimVisas.root }),
      ]),
  });
}
