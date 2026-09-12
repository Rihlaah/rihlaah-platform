'use client';

import { useQuery } from '@tanstack/react-query';

import { accommodationService, cityService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

// Admin-edited reference data used to populate the accommodation city/hotel
// dropdowns in the trip wizard and trip detail page (cityService.getActive /
// accommodationService.getActive). A companion card adds airport/airline
// reference-data hooks to this same file.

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
