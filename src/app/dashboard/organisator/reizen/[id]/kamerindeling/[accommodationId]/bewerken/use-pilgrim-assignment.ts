'use client';

import { useCallback } from 'react';

import { roomAssignmentService } from '@/lib/database';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';
import { ROOM_FULL_REFUSAL } from '@/lib/services/room-assignment/manual-assignment-rules';
import { TRIP_ARCHIVED_MESSAGE } from '@/lib/services/trip/trip-refusals';

import { ROOM_EDIT_ERRORS } from './room-edit-errors';
import { buildUserName, isRoomFull } from './use-edit-room-assignment';

import type { Pilgrim, RoomAvailability, TripWithDetails, User } from '@/lib/types';

interface AssignmentStateActions {
  setRoomAvailability: React.Dispatch<React.SetStateAction<RoomAvailability[]>>;
  setUnassignedPilgrims: React.Dispatch<React.SetStateAction<Pilgrim[]>>;
  setSelectedRoom: React.Dispatch<React.SetStateAction<RoomAvailability | null>>;
  setError: (msg: string) => void;
  setSaving: (saving: boolean) => void;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
  invalidateRoomCaches: () => void;
}

interface AssignmentReadState {
  trip: TripWithDetails | null;
  roomAvailability: RoomAvailability[];
  unassignedPilgrims: Pilgrim[];
  selectedRoom: RoomAvailability | null;
  user: User | null;
}

type RoomAvailabilitySnapshot = {
  rooms: RoomAvailability[];
  unassigned: Pilgrim[];
  selected: RoomAvailability | null;
};

const ARCHIVED_ERROR = TRIP_ARCHIVED_MESSAGE;
const ADDITION_FALLBACK_ERROR = ROOM_EDIT_ERRORS.addPilgrim;

/** The server's Dutch refusal (gender lock, full room, archived), else a generic line. */
function additionErrorMessage(error: unknown): string {
  return error instanceof RoomAssignmentRefusedError ? error.message : ADDITION_FALLBACK_ERROR;
}

// Module-level dedup + serialization for pilgrim removals. Without this,
// rapid clicks let optimistic UI updates race the backend: a background
// reload can land between two deletes and re-introduce a pilgrim the user
// has already removed.
const inflightRemovals = new Set<string>();
let removalChain: Promise<void> = Promise.resolve();

function isArchived(trip: TripWithDetails | null): boolean {
  return isTripArchived(trip);
}

function takeSnapshot(read: AssignmentReadState): RoomAvailabilitySnapshot {
  return {
    rooms: [...read.roomAvailability],
    unassigned: [...read.unassignedPilgrims],
    selected: read.selectedRoom ? { ...read.selectedRoom } : null,
  };
}

function restoreSnapshot(
  snapshot: RoomAvailabilitySnapshot,
  actions: AssignmentStateActions,
): void {
  actions.setRoomAvailability(snapshot.rooms);
  actions.setUnassignedPilgrims(snapshot.unassigned);
  if (snapshot.selected) {
    actions.setSelectedRoom(snapshot.selected);
  }
}

function applyRemoveFromRooms(
  rooms: RoomAvailability[],
  selectedRoomId: string | undefined,
  assignmentId: string,
): RoomAvailability[] {
  return rooms.map((room) =>
    room.id === selectedRoomId
      ? {
          ...room,
          assignments:
            room.assignments?.filter((assignment) => assignment.id !== assignmentId) ?? [],
        }
      : room,
  );
}

function applyAddToRooms(
  rooms: RoomAvailability[],
  targetRoomId: string,
  tempAssignment: NonNullable<RoomAvailability['assignments']>[0],
): RoomAvailability[] {
  return rooms.map((room) =>
    room.id === targetRoomId
      ? { ...room, assignments: [...(room.assignments ?? []), tempAssignment] }
      : room,
  );
}

interface ReplaceTempParams {
  rooms: RoomAvailability[];
  targetRoomId: string;
  tempId: string;
  realAssignment: NonNullable<RoomAvailability['assignments']>[0];
}

function applyReplaceTemp({
  rooms,
  targetRoomId,
  tempId,
  realAssignment,
}: ReplaceTempParams): RoomAvailability[] {
  const replaceTemp = (assignment: { id: string }) =>
    assignment.id === tempId ? realAssignment : assignment;
  return rooms.map((room) =>
    room.id === targetRoomId
      ? { ...room, assignments: room.assignments?.map(replaceTemp) ?? [] }
      : room,
  ) as RoomAvailability[];
}

export interface PilgrimAssignmentHandlers {
  handleRemovePilgrim: (assignmentId: string, pilgrimId: string) => Promise<void>;
  handleAddPilgrim: (pilgrimId: string) => Promise<void>;
}

function makeTempAssignment(
  selectedRoomId: string,
  pilgrimId: string,
  foundPilgrim: Pilgrim,
): NonNullable<RoomAvailability['assignments']>[0] {
  return {
    id: `temp-${Date.now()}-${pilgrimId}`,
    room_availability_id: selectedRoomId,
    pilgrim_id: pilgrimId,
    assigned_at: new Date().toISOString(),
    assigned_by: null as string | null,
    pilgrim: foundPilgrim,
  };
}

interface OptimisticAddParams {
  actions: AssignmentStateActions;
  pilgrimId: string;
  selectedRoomId: string;
  tempAssignment: NonNullable<RoomAvailability['assignments']>[0];
}

function applyOptimisticAdd({
  actions,
  pilgrimId,
  selectedRoomId,
  tempAssignment,
}: OptimisticAddParams): void {
  actions.setUnassignedPilgrims((prev) => prev.filter((unassigned) => unassigned.id !== pilgrimId));
  actions.setRoomAvailability((prev) => applyAddToRooms(prev, selectedRoomId, tempAssignment));
  actions.setSelectedRoom((prev) =>
    prev ? { ...prev, assignments: [...(prev.assignments ?? []), tempAssignment] } : null,
  );
}

interface RealAssignmentParams {
  actions: AssignmentStateActions;
  selectedRoomId: string;
  tempId: string;
  result: NonNullable<RoomAvailability['assignments']>[0];
}

function applyRealAssignment({
  actions,
  selectedRoomId,
  tempId,
  result,
}: RealAssignmentParams): void {
  actions.setRoomAvailability((prev) =>
    applyReplaceTemp({ rooms: prev, targetRoomId: selectedRoomId, tempId, realAssignment: result }),
  );
  actions.setSelectedRoom((prev) =>
    prev
      ? {
          ...prev,
          assignments:
            prev.assignments?.map((assignment) =>
              assignment.id === tempId ? result : assignment,
            ) ?? [],
        }
      : null,
  );
}

interface PilgrimRemovalParams {
  assignmentId: string;
  pilgrimId: string;
  read: AssignmentReadState;
  actions: AssignmentStateActions;
}

async function executePilgrimRemoval({
  assignmentId,
  pilgrimId,
  read,
  actions,
}: PilgrimRemovalParams): Promise<void> {
  const toRemove = read.selectedRoom?.assignments?.find(
    (assignment) => assignment.id === assignmentId,
  );
  if (!toRemove?.pilgrim) {
    throw new Error('Assignment not found');
  }
  actions.setRoomAvailability((prev) =>
    applyRemoveFromRooms(prev, read.selectedRoom?.id, assignmentId),
  );
  actions.setUnassignedPilgrims((prev) =>
    prev.some((pilgrim) => pilgrim.id === pilgrimId) ? prev : [...prev, toRemove.pilgrim!],
  );
  actions.setSelectedRoom((prev) =>
    prev
      ? {
          ...prev,
          assignments:
            prev.assignments?.filter((assignment) => assignment.id !== assignmentId) ?? [],
        }
      : null,
  );
  await roomAssignmentService.removePilgrimWithReason(
    assignmentId,
    `Handmatig uit kamer verwijderd door ${buildUserName(read.user)}`,
  );
  actions.invalidateRoomCaches();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('roomDataChanged'));
  }
  // Only refresh once the queue drains. Otherwise a reload that completes
  // between two queued deletes overwrites our optimistic state with a
  // half-deleted DB snapshot and the second pilgrim "reappears".
  if (inflightRemovals.size <= 1) {
    actions.loadRoomData(false).catch((_err: unknown) => {});
  }
}

interface PilgrimAdditionParams {
  pilgrimId: string;
  selectedRoomId: string;
  read: AssignmentReadState;
  actions: AssignmentStateActions;
}

async function executePilgrimAddition({
  pilgrimId,
  selectedRoomId,
  read,
  actions,
}: PilgrimAdditionParams): Promise<void> {
  const foundPilgrim = read.unassignedPilgrims.find((unassigned) => unassigned.id === pilgrimId);
  if (!foundPilgrim) {
    throw new Error('Pilgrim not found in unassigned list');
  }
  const tempAssignment = makeTempAssignment(selectedRoomId, pilgrimId, foundPilgrim);
  applyOptimisticAdd({ actions, pilgrimId, selectedRoomId, tempAssignment });
  const result = await roomAssignmentService.assignPilgrim({
    room_availability_id: selectedRoomId,
    pilgrim_id: pilgrimId,
  });
  actions.invalidateRoomCaches();
  if (result) {
    applyRealAssignment({ actions, selectedRoomId, tempId: tempAssignment.id, result });
  }
  actions.loadRoomData(false).catch((_err: unknown) => {});
}

async function runPilgrimRemoval(
  ids: { assignmentId: string; pilgrimId: string },
  read: AssignmentReadState,
  actions: AssignmentStateActions,
): Promise<void> {
  const { assignmentId, pilgrimId } = ids;
  const snapshot = takeSnapshot(read);
  try {
    actions.setSaving(true);
    await executePilgrimRemoval({ assignmentId, pilgrimId, read, actions });
  } catch {
    restoreSnapshot(snapshot, actions);
    actions.setError(ROOM_EDIT_ERRORS.removePilgrim);
  } finally {
    inflightRemovals.delete(assignmentId);
    actions.setSaving(false);
  }
}

async function safeRemovePilgrim(
  ids: { assignmentId: string; pilgrimId: string },
  read: AssignmentReadState,
  actions: AssignmentStateActions,
): Promise<void> {
  if (isArchived(read.trip)) {
    actions.setError(ARCHIVED_ERROR);
    return;
  }
  // Ignore duplicate clicks on the same assignment while a previous
  // removal is in flight — they always end up hitting the "already
  // removed" path on the backend.
  if (inflightRemovals.has(ids.assignmentId)) {
    return;
  }
  inflightRemovals.add(ids.assignmentId);
  // Serialize removals so the optimistic UI updates and the backend
  // confirmations stay in lockstep.
  removalChain = removalChain.then(() => runPilgrimRemoval(ids, read, actions));
  return removalChain;
}

async function safeAddPilgrim(
  pilgrimId: string,
  read: AssignmentReadState,
  actions: AssignmentStateActions,
): Promise<void> {
  if (!read.selectedRoom) {
    return;
  }
  if (isArchived(read.trip)) {
    actions.setError(ARCHIVED_ERROR);
    return;
  }
  const pilgrimToCheck = read.unassignedPilgrims.find((unassigned) => unassigned.id === pilgrimId);
  if (pilgrimToCheck && isRoomFull(read.selectedRoom, pilgrimToCheck)) {
    actions.setError(ROOM_FULL_REFUSAL.error);
    return;
  }
  const snapshot = takeSnapshot(read);
  try {
    actions.setSaving(true);
    await executePilgrimAddition({
      pilgrimId,
      selectedRoomId: read.selectedRoom.id,
      read,
      actions,
    });
  } catch (error) {
    restoreSnapshot(snapshot, actions);
    actions.setError(additionErrorMessage(error));
  } finally {
    actions.setSaving(false);
  }
}

export function usePilgrimAssignment(
  read: AssignmentReadState,
  actions: AssignmentStateActions,
): PilgrimAssignmentHandlers {
  const handleRemovePilgrim = useCallback(
    (assignmentId: string, pilgrimId: string) =>
      safeRemovePilgrim({ assignmentId, pilgrimId }, read, actions),
    [read, actions],
  );

  const handleAddPilgrim = useCallback(
    (pilgrimId: string) => safeAddPilgrim(pilgrimId, read, actions),
    [read, actions],
  );

  return { handleRemovePilgrim, handleAddPilgrim };
}
