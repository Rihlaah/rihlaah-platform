'use client';

import { useParams } from 'next/navigation';

import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { EMPTY_TRIP_PERSON_TYPES, useTripPersonTypes } from '@/hooks/queries/useTrips';

import type { TripPersonTypes } from '@/hooks/queries/useTrips';

/**
 * Person-type context for the trip in the route. Shared by the kamerindeling
 * overview and its bewerken screen so both name a room's bedless occupants
 * from the person type they booked.
 */
export function useOccupancyPersonTypes(): TripPersonTypes {
  const params = useParams();
  const { data: currentUser } = useCurrentUser();
  const { data = EMPTY_TRIP_PERSON_TYPES } = useTripPersonTypes(
    currentUser?.organization_id,
    params.id as string,
  );
  return data;
}
