'use client';

import { useMemo, useState } from 'react';

import {
  buildExtraFilterOptions,
  indexExtrasByPilgrim,
} from '@/lib/booking-extras/trip-extras-list';
import { useTripExtrasSummary, useTripPilgrimExtras } from '@/hooks/queries/useBookedExtras';

/** Extras per pilgrim, the filter options with counts, and the selected filter. */
export function useTripExtrasFilter(tripId: string) {
  const [selectedExtraCode, setSelectedExtraCode] = useState<string | null>(null);
  const pilgrimExtrasQuery = useTripPilgrimExtras(tripId);
  const summaryQuery = useTripExtrasSummary(tripId);

  const extrasIndex = useMemo(
    () => indexExtrasByPilgrim(pilgrimExtrasQuery.data ?? []),
    [pilgrimExtrasQuery.data],
  );
  const filterOptions = useMemo(
    () => buildExtraFilterOptions(summaryQuery.data ?? []),
    [summaryQuery.data],
  );

  return { extrasIndex, filterOptions, selectedExtraCode, setSelectedExtraCode };
}
