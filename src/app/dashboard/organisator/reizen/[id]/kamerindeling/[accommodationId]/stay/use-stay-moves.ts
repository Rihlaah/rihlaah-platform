'use client';

import { useCallback, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { roomAssignmentService } from '@/lib/database';
import { queryKeys } from '@/lib/query-keys';
import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';
import { OTHER_HOTEL_CODE } from '@/lib/services/room-assignment/manual-assignment-rules';
import { planDrop } from '@/lib/services/room-assignment/stay-board';

import type { MirrorMoves } from './use-mirror-moves';
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { OtherHotelNames } from '@/lib/services/room-assignment/manual-assignment-rules';
import type { RoomAvailability } from '@/lib/types';

/** What each hotel column reports to the page: its rooms and the stays it loaded. */
export interface ColumnData {
  rooms: RoomAvailability[];
  upgradeStay: UpgradeStay | null;
}

export type Columns = Record<string, ColumnData>;

export interface RoomPlacement {
  hotelId: string;
  roomId: string;
  roomNumber: string;
  assignmentId: string;
}

export interface Move {
  pilgrimId: string;
  hotelId: string;
  roomId: string;
}

/** A move that waits for the confirmation; `names` come from a refusal of the server. */
export type PendingMove = Move & { names?: OtherHotelNames };

export function placementOf(columns: Columns, pilgrimId: string): RoomPlacement | null {
  for (const [hotelId, column] of Object.entries(columns)) {
    for (const room of column.rooms) {
      const assignment = room.assignments?.find((entry) => entry.pilgrim_id === pilgrimId);
      if (assignment) {
        return {
          hotelId,
          roomId: room.id,
          roomNumber: room.room_number,
          assignmentId: assignment.id,
        };
      }
    }
  }
  return null;
}

/** Reloads every column: a placement also frees the pilgrim's room in the other hotel. */
export const ROOM_DATA_CHANGED = 'roomDataChanged';

export function announceRoomChange(): void {
  window.dispatchEvent(new CustomEvent(ROOM_DATA_CHANGED));
}

export function useInvalidateStay(tripId: string): (hotelId: string) => void {
  const queryClient = useQueryClient();
  return useCallback(
    (hotelId: string) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rooms.byAccommodation(hotelId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.occupancy(tripId) });
    },
    [queryClient, tripId],
  );
}

function otherHotelNamesOf(error: unknown): OtherHotelNames | null {
  const refused = error instanceof RoomAssignmentRefusedError && error.code === OTHER_HOTEL_CODE;
  return refused ? (error.otherHotel ?? null) : null;
}

interface StayMovesInput {
  tripId: string;
  columns: Columns;
  upgradeStay: UpgradeStay | null;
  fallbackError: string;
  /** Card #866: what a move within one hotel also does in the other cities. */
  mirror: MirrorMoves;
}

interface PlaceOptions {
  /** The organizer agreed to another hotel than booked. */
  confirmed: boolean;
  /** False for a move between the two hotels of a stay: that is for this city only. */
  mirrored: boolean;
}

type PlaceMoveInput = Pick<StayMovesInput, 'tripId' | 'fallbackError' | 'mirror'>;

function usePlaceMove({ tripId, fallbackError, mirror }: PlaceMoveInput) {
  const invalidate = useInvalidateStay(tripId);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const place = async (move: Move, { confirmed, mirrored }: PlaceOptions) => {
    let isPlaced = false;
    mirror.forget();
    setSaving(true);
    setError(null);
    try {
      await roomAssignmentService.assignPilgrim({
        room_availability_id: move.roomId,
        pilgrim_id: move.pilgrimId,
        ...(confirmed ? { other_hotel_confirmed: true } : {}),
      });
      isPlaced = true;
      setPending(null);
    } catch (failure) {
      const names = confirmed ? null : otherHotelNamesOf(failure);
      setPending(names ? { ...move, names } : null);
      if (!names) {
        setError(failure instanceof RoomAssignmentRefusedError ? failure.message : fallbackError);
      }
    } finally {
      setSaving(false);
      invalidate(move.hotelId);
      announceRoomChange();
    }
    if (isPlaced && mirrored) {
      await mirror.follow(move);
    }
  };

  return { pending, setPending, error, saving, place };
}

export function useStayMoves({ columns, upgradeStay, ...input }: StayMovesInput) {
  const { pending, setPending, error, saving, place } = usePlaceMove(input);

  const requestMove = (move: Move) => {
    const placement = placementOf(columns, move.pilgrimId);
    const plan = planDrop({ ...move, upgradeStay, placement });
    if (plan.kind === 'confirm') {
      setPending(move);
    } else if (plan.kind === 'assign') {
      const mirrored = !placement || placement.hotelId === move.hotelId;
      void place(move, { confirmed: plan.confirmed, mirrored });
    }
  };

  return {
    pending,
    error,
    saving,
    requestMove,
    confirmMove: () =>
      pending ? place(pending, { confirmed: true, mirrored: false }) : Promise.resolve(),
    cancelMove: () => setPending(null),
  };
}
