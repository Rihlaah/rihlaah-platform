'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import {
  fetchBookingExtrasAssignment,
  fetchTripExtrasSummary,
  fetchTripPilgrimExtras,
  saveExtraAssignment,
} from '@/lib/repositories/booked-extras-repository';

import type { ExtraAssignmentPayload } from '@/lib/booking-extras/extras-assignment';

/** Per (pilgrim, extra) rows of a trip, for the Extra's column. */
export function useTripPilgrimExtras(tripId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.trips.extras(tripId ?? ''), 'pilgrims'] as const,
    queryFn: () => fetchTripPilgrimExtras(tripId!),
    enabled: Boolean(tripId),
    staleTime: staleTimes.standard,
  });
}

/** Per extra counts of a trip, for the filter dropdown. */
export function useTripExtrasSummary(tripId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.trips.extras(tripId ?? ''), 'summary'] as const,
    queryFn: () => fetchTripExtrasSummary(tripId!),
    enabled: Boolean(tripId),
    staleTime: staleTimes.standard,
  });
}

export function useBookingExtrasAssignment(bookingId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.bookings.extras(bookingId ?? ''),
    queryFn: () => fetchBookingExtrasAssignment(bookingId!),
    enabled: Boolean(bookingId),
    staleTime: staleTimes.volatile,
  });
}

interface SaveAssignmentVariables {
  payload: ExtraAssignmentPayload;
}

/** Saves one extra's assignment, then refreshes the booking editor and the trip list. */
export function useSaveExtraAssignment(bookingId: string, tripId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload }: SaveAssignmentVariables) => saveExtraAssignment(bookingId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.extras(bookingId) });
      if (tripId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.trips.extras(tripId) });
      }
    },
  });
}
