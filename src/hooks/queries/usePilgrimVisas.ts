'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { visaService } from '@/lib/repositories/visa-repository';

import type { SavePilgrimVisaInput } from '@/lib/types/visa-board';
import type { QueryClient } from '@tanstack/react-query';

function invalidateVisaQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.pilgrimVisas.root }),
    queryClient.invalidateQueries({ queryKey: queryKeys.visaBoard.root }),
  ]);
}

/** All visas of a pilgrim, latest expiry first. */
export function usePilgrimVisas(pilgrimId: string | null) {
  return useQuery({
    queryKey: queryKeys.pilgrimVisas.byPilgrim(pilgrimId ?? ''),
    queryFn: () => visaService.getPilgrimVisas(pilgrimId as string),
    enabled: !!pilgrimId,
    staleTime: staleTimes.standard,
  });
}

/** Create (no `visaId`) or update a pilgrim visa. */
export function useSavePilgrimVisa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SavePilgrimVisaInput) => visaService.savePilgrimVisa(input),
    onSuccess: () => invalidateVisaQueries(queryClient),
  });
}

/** Delete a pilgrim visa; fails with VISA_LINKED_TO_APPROVED_TRIP when still linked. */
export function useDeletePilgrimVisa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (visaId: string) => visaService.deletePilgrimVisa(visaId),
    onSuccess: () => invalidateVisaQueries(queryClient),
  });
}
