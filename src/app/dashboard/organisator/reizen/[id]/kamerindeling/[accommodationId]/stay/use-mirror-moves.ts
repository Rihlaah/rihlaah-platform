'use client';

import { useRef, useState } from 'react';

import { mirrorPilgrimMoveAction } from '@/lib/actions/mirror-pilgrim-move';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { standardHotels } from '@/lib/utils/upgrade-hotels';

import { useInvalidateStay } from './use-stay-moves';

import type { MirrorMoveOutcome } from '@/lib/services/room-assignment/mirror-move-types';
import type { TripWithDetails } from '@/lib/types';

/** Card #866: "Ook in de andere hotels", a move that also applies to the other cities. */

/** Who was moved, and the hotel where that happened. */
export interface MovedPilgrim {
  pilgrimId: string;
  hotelId: string;
}

export interface MirroredMove {
  pilgrimId: string;
  /** Null when the server could not be reached or failed as a whole. */
  outcome: MirrorMoveOutcome | null;
}

/** False on an archived trip, and with one city: its upgrade hotel never follows a move. */
function hasHotelsToFollow(trip: TripWithDetails): boolean {
  return !isTripArchived(trip) && standardHotels(trip.accommodations ?? []).length > 1;
}

export function useMirrorMoves(tripId: string, trip: TripWithDetails) {
  const invalidate = useInvalidateStay(tripId);
  const isOffered = hasHotelsToFollow(trip);
  const [isOn, setIsOn] = useState(true);
  const [moves, setMoves] = useState<MirroredMove[]>([]);
  const queue = useRef({ tail: Promise.resolve(), waiting: 0 });

  /** A new change starts: the message of the last one goes, unless one is still on its way. */
  const forget = () => {
    if (queue.current.waiting === 0) {
      setMoves([]);
    }
  };

  const copy = async ({ pilgrimId, hotelId }: MovedPilgrim): Promise<void> => {
    const input = { tripId, accommodationId: hotelId, pilgrimId };
    const outcome = await mirrorPilgrimMoveAction(input).catch(() => null);
    queue.current.waiting -= 1;
    // Only the last outcome counts for somebody who was moved twice.
    setMoves((previous) => [
      ...previous.filter((move) => move.pilgrimId !== pilgrimId),
      { pilgrimId, outcome },
    ]);
    outcome?.hotels.forEach((hotel) => invalidate(hotel.accommodationId));
  };

  /**
   * Call it after the change in this hotel is saved. One at a time: a second pilgrim can follow the
   * first one, who has to be in the right room there by then.
   */
  const follow = (moved: MovedPilgrim): Promise<void> => {
    if (!isOffered || !isOn) {
      return Promise.resolve();
    }
    queue.current.waiting += 1;
    queue.current.tail = queue.current.tail.then(() => copy(moved));
    return queue.current.tail;
  };

  return { isOffered, isOn, setIsOn, moves, forget, follow };
}

export type MirrorMoves = ReturnType<typeof useMirrorMoves>;
