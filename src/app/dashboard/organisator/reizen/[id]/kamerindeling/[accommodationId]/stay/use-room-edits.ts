'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';
import { localizeRefusalText, TripArchivedError } from '@/lib/services/trip/trip-refusals';

import {
  deleteRoom,
  editorName,
  type GuideMove,
  moveGuide,
  moveOrganizer,
  type OrganizerMove,
  renameRoom,
  takeGuideOut,
  takeOrganizerOut,
  takePilgrimOut,
} from './room-edits';
import { announceRoomChange, useInvalidateStay } from './use-stay-moves';

import type { MirrorMoves } from './use-mirror-moves';
import type { RoomAvailability, User } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

type ErrorKey =
  | 'renameRoom'
  | 'removeRoom'
  | 'removePilgrim'
  | 'addGuide'
  | 'removeGuide'
  | 'addStaff'
  | 'removeStaff';

interface EditRequest {
  hotelId: string;
  errorKey: ErrorKey;
  write: () => Promise<void>;
  /** Runs after the write succeeded. */
  onSaved?: () => void;
}

/** A pilgrim in a room, with the row that places them there. */
interface SeatedPilgrim {
  hotelId: string;
  assignmentId: string;
  pilgrimId: string;
}

function useErrorText() {
  const translateErrors = useTranslations('trips.rooms.errors');
  const translateRefusals = useTranslations('trips.refusals');
  return (failure: unknown, errorKey: ErrorKey): string => {
    const isRefusal =
      failure instanceof RoomAssignmentRefusedError || failure instanceof TripArchivedError;
    return isRefusal
      ? localizeRefusalText(failure.message, translateRefusals)
      : translateErrors(errorKey);
  };
}

/**
 * Runs the edits one after the other. The columns reload once the last one is done: a reload
 * between two edits would show somebody again whom the organiser already took out.
 */
function useEditQueue(tripId: string) {
  const invalidate = useInvalidateStay(tripId);
  const errorText = useErrorText();
  const queue = useRef({ tail: Promise.resolve(), waiting: 0 });
  const [error, setError] = useState<string | null>(null);

  const run = ({ hotelId, errorKey, write, onSaved }: EditRequest): Promise<void> => {
    const current = queue.current;
    current.waiting += 1;
    setError(null);
    current.tail = current.tail.then(async () => {
      try {
        await write();
        onSaved?.();
      } catch (failure) {
        setError(errorText(failure, errorKey));
      } finally {
        current.waiting -= 1;
        invalidate(hotelId);
        if (current.waiting === 0) {
          announceRoomChange();
        }
      }
    });
    return current.tail;
  };

  return { run, error };
}

interface RoomEditsInput {
  tripId: string;
  user: User | null;
  mirror: MirrorMoves;
  roomCountMode: RoomCountMode | null | undefined;
}

export function useRoomEdits({ tripId, user, mirror, roomCountMode }: RoomEditsInput) {
  const { run, error } = useEditQueue(tripId);
  const editor = editorName(user);
  return {
    error,
    removePilgrim: ({ hotelId, assignmentId, pilgrimId }: SeatedPilgrim) => {
      mirror.forget();
      return run({
        hotelId,
        errorKey: 'removePilgrim',
        write: () => takePilgrimOut(assignmentId, editor),
        onSaved: () => void mirror.follow({ pilgrimId, hotelId }),
      });
    },
    removeGuide: (hotelId: string, assignmentId: string) =>
      run({ hotelId, errorKey: 'removeGuide', write: () => takeGuideOut(assignmentId) }),
    moveGuide: (move: GuideMove) =>
      run({ hotelId: move.hotelId, errorKey: 'addGuide', write: () => moveGuide(move) }),
    removeOrganizer: (hotelId: string, assignmentId: string) =>
      run({ hotelId, errorKey: 'removeStaff', write: () => takeOrganizerOut(assignmentId) }),
    moveOrganizer: (move: OrganizerMove) =>
      run({ hotelId: move.hotelId, errorKey: 'addStaff', write: () => moveOrganizer(move) }),
    renameRoom: (hotelId: string, roomId: string, name: string) =>
      run({ hotelId, errorKey: 'renameRoom', write: () => renameRoom(roomId, name) }),
    deleteRoom: (hotelId: string, room: RoomAvailability) =>
      run({
        hotelId,
        errorKey: 'removeRoom',
        write: () => deleteRoom({ hotelId, room, editor, roomCountMode }),
      }),
  };
}

export type RoomEdits = ReturnType<typeof useRoomEdits>;
