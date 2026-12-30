'use client';

import { useCallback } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { type HajjWriteResult, sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { potentialApiPath } from '@/hooks/queries/useHajjPotentials';

// Card #860: the writes of one potential. Every answer is a result, also a lost connection (null),
// and after a success the list and the potential are read again.

export type HajjPotentialWrite<T = unknown> = HajjWriteResult<T> | null;

export function useHajjPotentialRequests(potentialId: string) {
  const queryClient = useQueryClient();
  const organizationId = getCurrentOrganizationId() ?? '';

  const refreshList = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.hajjDashboard.potentials(organizationId),
      }),
    [queryClient, organizationId],
  );
  const refresh = useCallback(async () => {
    await refreshList();
    await queryClient.invalidateQueries({
      queryKey: queryKeys.hajjDashboard.potentialDetail(organizationId, potentialId),
    });
  }, [queryClient, refreshList, organizationId, potentialId]);

  const send = useCallback(
    <T>(
      method: 'POST' | 'PATCH' | 'DELETE',
      suffix = '',
      body?: unknown,
    ): Promise<HajjPotentialWrite<T>> =>
      sendHajjRequest<T>(`${potentialApiPath(potentialId)}${suffix}`, method, body).catch(
        () => null,
      ),
    [potentialId],
  );

  return { send, refresh, refreshList };
}
