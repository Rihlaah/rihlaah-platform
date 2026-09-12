'use client';

import { useQuery } from '@tanstack/react-query';

import { airlineService, airportService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

// ============================================================
// Airport / airline reference data (STATIC tier — admin-edited)
// ============================================================

/**
 * Selectable airports for the flight dropdowns. Read-only reference data, so
 * there is no mutation hook and nothing to invalidate from this app.
 */
export function useActiveAirports() {
  return useQuery({
    queryKey: queryKeys.airports.active(),
    queryFn: () => airportService.getActive(),
    staleTime: staleTimes.static,
  });
}

/** Selectable airlines for the flight dropdowns. See `useActiveAirports`. */
export function useActiveAirlines() {
  return useQuery({
    queryKey: queryKeys.airlines.active(),
    queryFn: () => airlineService.getActive(),
    staleTime: staleTimes.static,
  });
}
