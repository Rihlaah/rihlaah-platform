'use client';

import { useQuery } from '@tanstack/react-query';

import {
  accommodationService,
  airlineService,
  airportService,
  cityService,
} from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

// ============================================================
// Reference data (STATIC tier — admin-edited). Read-only, so there is no
// mutation hook and nothing to invalidate from this app.
// ============================================================

/** Active cities (cityService.getActive). */
export function useActiveCities() {
  return useQuery({
    queryKey: queryKeys.cities.active(),
    queryFn: () => cityService.getActive(),
    staleTime: staleTimes.static,
  });
}

/** Active accommodations (accommodationService.getActive). */
export function useActiveAccommodations() {
  return useQuery({
    queryKey: queryKeys.accommodations.active(),
    queryFn: () => accommodationService.getActive(),
    staleTime: staleTimes.static,
  });
}

/** Selectable airports for the flight dropdowns. */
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
