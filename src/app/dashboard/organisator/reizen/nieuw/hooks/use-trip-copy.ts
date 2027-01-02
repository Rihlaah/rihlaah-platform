import { useState } from 'react';

import { useQuery } from '@tanstack/react-query';

import { newTripService, roomTypeCountsService, tripService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { HAJJ_TRIP_TYPE, UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';
import { standardHotels } from '@/lib/utils/upgrade-hotels';
import { useHajjModuleEnabled } from '@/hooks/useHajjModuleEnabled';

import { copiedTripData } from '../domain/copy-trip';

import type { TripCreationData } from '../domain/wizard-data';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

/** The recent trips that can be copied; Hajj trips only with the Hajj module. */
export function useCopyableTrips(organizationId: string) {
  const hajjEnabled = useHajjModuleEnabled(true);
  const types = hajjEnabled ? [UMRAH_TRIP_TYPE, HAJJ_TRIP_TYPE] : [UMRAH_TRIP_TYPE];
  return useQuery({
    queryKey: [...queryKeys.trips.copyable(organizationId), ...types],
    queryFn: () => newTripService.getCopyableTrips(organizationId, types),
    staleTime: staleTimes.session,
  });
}

interface TripCopyInput {
  settings: TripScheduleSettings;
  onCopied: (data: TripCreationData) => void;
}

/** Reads a trip and hands it over as the start of a new one. Nothing is created. */
export function useTripCopy({ settings, onCopied }: TripCopyInput) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'failed'>('idle');
  const copy = async (tripId: string, departureDate: string): Promise<void> => {
    setStatus('copying');
    try {
      const source = await tripService.getWithDetails(tripId);
      const hotels = standardHotels(source.accommodations ?? []);
      const roomTypes = await Promise.all(
        hotels.map((hotel) => roomTypeCountsService.getByAccommodationId(hotel.id)),
      );
      setStatus('idle');
      onCopied(copiedTripData({ source, roomTypes: roomTypes.flat(), departureDate, settings }));
    } catch {
      setStatus('failed');
    }
  };
  return { status, copy };
}
