'use client';

import {
  useActiveAccommodations,
  useActiveAirlines,
  useActiveAirports,
  useActiveCities,
} from '@/hooks/queries/useReferenceData';

import type { Accommodation, Airline, Airport, City } from '@/lib/types';

// The catalogue the overview editor picks from: hotels per city, airlines and airports.

export interface OverviewCatalog {
  cities: City[];
  accommodations: Accommodation[];
  airports: Airport[];
  airlines: Airline[];
}

export function useOverviewCatalog() {
  const cities = useActiveCities();
  const accommodations = useActiveAccommodations();
  const airports = useActiveAirports();
  const airlines = useActiveAirlines();
  const queries = [cities, accommodations, airports, airlines];
  const data: OverviewCatalog | undefined =
    cities.data && accommodations.data && airports.data && airlines.data
      ? {
          cities: cities.data,
          accommodations: accommodations.data,
          airports: airports.data,
          airlines: airlines.data,
        }
      : undefined;
  return {
    data,
    isError: queries.some((query) => query.isError),
    retry: () => queries.forEach((query) => void query.refetch()),
  };
}
