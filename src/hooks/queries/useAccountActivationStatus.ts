'use client';

import { useQuery } from '@tanstack/react-query';

const STALE_TIME_MS = 60_000;

export function accountActivationStatusKey(userId: string | null) {
  return ['users', 'activation-status', userId] as const;
}

async function fetchActivationStatus(userId: string): Promise<{ activated: boolean } | null> {
  const response = await fetch(`/api/organizer/users/${userId}/activation-status`);
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as { activated: boolean };
}

/**
 * Whether a pilgrim or guide of the caller's organization activated their
 * account (card #618). null while loading or when it cannot be read.
 */
export function useAccountActivationStatus(userId: string | null) {
  return useQuery({
    queryKey: accountActivationStatusKey(userId),
    queryFn: () => fetchActivationStatus(userId as string),
    enabled: Boolean(userId),
    staleTime: STALE_TIME_MS,
  });
}
