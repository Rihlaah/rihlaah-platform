'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import {
  fetchBookingExtrasAssignment,
  fetchIsAdminEntered,
  fetchTripExtrasSummary,
  fetchTripPilgrimExtras,
  saveExtraAssignment,
} from '@/lib/repositories/booked-extras-repository';
import { fetchTripStayHotels } from '@/lib/repositories/upgrade-hotel-repository';

import { authHeaders, fetchAccessToken } from './useBookings';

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

/** Card #804: whether rihlaah-admin entered the booking. */
export function useIsAdminEnteredBooking(bookingId: string): boolean {
  const query = useQuery({
    queryKey: [...queryKeys.bookings.detail(bookingId), 'admin-entered'] as const,
    queryFn: () => fetchIsAdminEntered(bookingId),
    staleTime: staleTimes.standard,
  });
  return query.data ?? false;
}

/** Card #804: hotel names of a trip by id. */
export function useTripHotelNames(tripId: string | undefined): Map<string, string> {
  const query = useQuery({
    queryKey: [...queryKeys.trips.extras(tripId ?? ''), 'hotels'] as const,
    queryFn: () => fetchTripStayHotels(tripId!),
    enabled: Boolean(tripId),
    staleTime: staleTimes.standard,
  });
  return new Map((query.data ?? []).map((hotel) => [hotel.id, hotel.hotel_name ?? '']));
}

/** Card #804: the server checks for partially filled rooms again. Best effort. */
export async function requestPartialRoomCheck(bookingId: string): Promise<void> {
  const accessToken = await fetchAccessToken();
  await fetch(`/api/organizer/bookings/${bookingId}/partial-room-check`, {
    method: 'POST',
    headers: authHeaders(accessToken),
  });
}
