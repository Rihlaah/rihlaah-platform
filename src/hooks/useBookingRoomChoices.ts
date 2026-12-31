'use client';

import { useState } from 'react';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { setBookingRoomChoices } from '@/lib/actions/booking';
import { queryKeys } from '@/lib/query-keys';
import { changedRoomChoices } from '@/lib/services/booking/room-choices-view';

import type {
  RoomChoiceChange,
  RoomChoicePerson,
  RoomDraft,
} from '@/lib/services/booking/room-choices-view';

/** Card #865: the unsaved room choices of a booking and saving them. */
export function useBookingRoomChoices(bookingId: string, persons: RoomChoicePerson[]) {
  const [draft, setDraft] = useState<RoomDraft>({});
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (changes: RoomChoiceChange[]) => {
      const result = await setBookingRoomChoices(bookingId, changes);
      // Also after a refusal: the rooms may have filled up or the trip been archived.
      await queryClient.invalidateQueries({ queryKey: queryKeys.bookings.detail(bookingId) });
      return result;
    },
    onSuccess: () => setDraft({}),
  });
  const changes = changedRoomChoices(persons, draft);
  const choose = (personId: string, roomNumber: number | null) => {
    mutation.reset();
    setDraft((previous) => ({ ...previous, [personId]: roomNumber }));
  };
  return {
    draft,
    choose,
    hasChanges: changes.length > 0,
    save: () => mutation.mutate(changes),
    isSaving: mutation.isPending,
    result: mutation.data,
    hasFailed: mutation.isError,
  };
}

export type BookingRoomChoices = ReturnType<typeof useBookingRoomChoices>;
