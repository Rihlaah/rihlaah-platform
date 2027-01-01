'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  linkBookingsAction,
  setRoomUnlinkedAction,
  unlinkBookingAction,
} from '@/lib/actions/booking';
import { queryKeys } from '@/lib/query-keys';

import type { RoomLinkResult } from '@/lib/services/booking/room-links-service';

/** Card #867: the changes of the "Kamers bij elkaar" block of one booking. */
export function useBookingRoomLinks(bookingId: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (change: () => Promise<RoomLinkResult>) => {
      const result = await change();
      // Also after a refusal: the links may have changed or the trip been archived.
      await queryClient.invalidateQueries({ queryKey: queryKeys.bookings.detail(bookingId) });
      return result;
    },
  });
  return {
    link: (otherBookingId: string) =>
      mutation.mutate(() => linkBookingsAction(bookingId, otherBookingId)),
    unlink: (targetBookingId: string) =>
      mutation.mutate(() => unlinkBookingAction(targetBookingId)),
    setUnlinked: (personIds: string[], unlinked: boolean) =>
      mutation.mutate(() => setRoomUnlinkedAction(bookingId, personIds, unlinked)),
    isSaving: mutation.isPending,
    result: mutation.data,
    hasFailed: mutation.isError,
  };
}

export type BookingRoomLinks = ReturnType<typeof useBookingRoomLinks>;
