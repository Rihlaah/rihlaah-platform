'use client';

import { useCallback, useMemo } from 'react';

import { roomGuideAssignmentService } from '@/lib/database';
import {
  buildTripGuideEntries,
  collectTripGuides,
  type TripGuideEntry,
} from '@/lib/helpers/room-guides';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';
import { ROOM_FULL_REFUSAL } from '@/lib/services/room-assignment/manual-assignment-rules';
import { TRIP_ARCHIVED_MESSAGE, TripArchivedError } from '@/lib/services/trip/trip-refusals';
import { countBedsTaken } from '@/lib/utils/room-occupancy-label';

import { ROOM_EDIT_ERRORS } from './room-edit-errors';

import type { GroupGuide, RoomAvailability, TripWithDetails } from '@/lib/types';

/**
 * Add, move and remove the guides of the trip on the room edit screen (card #680). Kept apart
 * from the pilgrim hooks: a guide needs no optimistic list juggling, the rooms are simply
 * reloaded after each write.
 */

export interface GuideAssignmentRead {
  trip: TripWithDetails | null;
  roomAvailability: RoomAvailability[];
  selectedRoom: RoomAvailability | null;
}

export interface GuideAssignmentActions {
  setError: (message: string) => void;
  setSaving: (saving: boolean) => void;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
  invalidateRoomCaches: () => void;
}

export interface GuideAssignmentHandlers {
  tripGuides: GroupGuide[];
  entries: TripGuideEntry[];
  handleAddGuide: (guideId: string) => Promise<void>;
  handleMoveGuide: (guideId: string) => Promise<void>;
  handleRemoveGuide: (assignmentId: string) => Promise<void>;
}

const ADD_FALLBACK_ERROR = ROOM_EDIT_ERRORS.addGuide;
const REMOVE_FALLBACK_ERROR = ROOM_EDIT_ERRORS.removeGuide;

/** The server's Dutch refusal (gender lock, full room, archived, ...), else the fallback line. */
function guideErrorMessage(error: unknown, fallback: string): string {
  const isDutchRefusal =
    error instanceof RoomAssignmentRefusedError || error instanceof TripArchivedError;
  return isDutchRefusal ? error.message : fallback;
}

async function runGuideWrite(
  write: () => Promise<unknown>,
  actions: GuideAssignmentActions,
  fallbackError: string,
): Promise<void> {
  try {
    actions.setSaving(true);
    await write();
    actions.invalidateRoomCaches();
    await actions.loadRoomData(false);
  } catch (error) {
    actions.setError(guideErrorMessage(error, fallbackError));
  } finally {
    actions.setSaving(false);
  }
}

interface GuidePlacementRequest {
  guideId: string;
  /** True moves the guide out of another room of the same hotel. */
  move: boolean;
}

async function placeGuide(
  { guideId, move }: GuidePlacementRequest,
  read: GuideAssignmentRead,
  actions: GuideAssignmentActions,
): Promise<void> {
  const { selectedRoom } = read;
  if (!selectedRoom) {
    return;
  }
  if (isTripArchived(read.trip)) {
    actions.setError(TRIP_ARCHIVED_MESSAGE);
    return;
  }
  if (countBedsTaken(selectedRoom) >= selectedRoom.places) {
    actions.setError(ROOM_FULL_REFUSAL.error);
    return;
  }
  const placement = { room_availability_id: selectedRoom.id, guide_id: guideId, move };
  await runGuideWrite(
    () => roomGuideAssignmentService.assignGuide(placement),
    actions,
    ADD_FALLBACK_ERROR,
  );
}

async function takeGuideOut(
  assignmentId: string,
  read: GuideAssignmentRead,
  actions: GuideAssignmentActions,
): Promise<void> {
  if (isTripArchived(read.trip)) {
    actions.setError(TRIP_ARCHIVED_MESSAGE);
    return;
  }
  await runGuideWrite(
    () => roomGuideAssignmentService.removeGuide(assignmentId),
    actions,
    REMOVE_FALLBACK_ERROR,
  );
}

export function useGuideRoomAssignment(
  read: GuideAssignmentRead,
  actions: GuideAssignmentActions,
): GuideAssignmentHandlers {
  const tripGuides = useMemo(() => collectTripGuides(read.trip), [read.trip]);
  const entries = useMemo(
    () => buildTripGuideEntries(tripGuides, read.roomAvailability),
    [tripGuides, read.roomAvailability],
  );
  const handleAddGuide = useCallback(
    (guideId: string) => placeGuide({ guideId, move: false }, read, actions),
    [read, actions],
  );
  const handleMoveGuide = useCallback(
    (guideId: string) => placeGuide({ guideId, move: true }, read, actions),
    [read, actions],
  );
  const handleRemoveGuide = useCallback(
    (assignmentId: string) => takeGuideOut(assignmentId, read, actions),
    [read, actions],
  );
  return { tripGuides, entries, handleAddGuide, handleMoveGuide, handleRemoveGuide };
}
