import { useMemo, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

import { getTripAppStatuses } from '@/lib/actions/app-access';
import { countAppStatuses } from '@/lib/helpers/app-status';
import { queryKeys } from '@/lib/query-keys';

import type { AppStatus, PilgrimAppStatus } from '@/lib/types/app-access';

const NONE: PilgrimAppStatus[] = [];
const REFRESH_WHILE_MAILING_MS = 30_000;

const hasMailUnderway = (statuses: PilgrimAppStatus[] | undefined) =>
  statuses?.some(({ reason }) => reason === 'mail_pending') ?? false;

/** Card #827: the app status per pilgrim of a trip, the totals and the chosen filter. */
export function useTripAppStatuses(tripId: string) {
  const [selectedStatus, setSelectedStatus] = useState<AppStatus | null>(null);
  const { data: statuses = NONE } = useQuery({
    // Below the trip, so that a reload of the trip reads these again too.
    queryKey: queryKeys.trips.appStatuses(tripId),
    queryFn: () => getTripAppStatuses(tripId),
    enabled: Boolean(tripId),
    refetchInterval: ({ state }) =>
      hasMailUnderway(state.data) ? REFRESH_WHILE_MAILING_MS : false,
  });
  const byPilgrim = useMemo(
    () => new Map(statuses.map((status) => [status.pilgrimId, status])),
    [statuses],
  );
  return {
    byPilgrim,
    totals: useMemo(() => countAppStatuses(statuses), [statuses]),
    selectedStatus,
    setSelectedStatus,
    matches: (pilgrimId: string) =>
      selectedStatus === null || byPilgrim.get(pilgrimId)?.status === selectedStatus,
  };
}
