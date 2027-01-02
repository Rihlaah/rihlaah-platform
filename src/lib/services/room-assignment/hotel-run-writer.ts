import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  putBackAssignments,
  readClearedAssignments,
  removeInsertedAssignments,
  undoWrites,
} from './hotel-run-restore';
import { addRooms } from './hotel-run-rooms';
import { planHotelRun } from './hotel-stays';
import { readPilgrimIdsInHotel } from './placed-pilgrims';
import { replaceUnplacedReasons } from './unplaced-reasons-store';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { HotelClearance, HotelRunPlan } from './hotel-run-planner';
import type { UndoStep } from './hotel-run-restore';
import type { AssignmentResult, RoomGenderUpdate } from './types';

/** Step 3 of an automatic run (card #865): the only step that writes. */

async function deleteAssignments({ roomIds, keptPilgrimIds }: HotelClearance): Promise<void> {
  const wipe = getSupabaseAdmin()
    .from('room_assignments')
    .delete()
    .in('room_availability_id', roomIds);
  const { error } = await (keptPilgrimIds.length > 0
    ? wipe.not('pilgrim_id', 'in', `(${keptPilgrimIds.join(',')})`)
    : wipe);
  if (error) {
    throw new Error(`Wipe Assignments Error: ${error.message}`);
  }
}

async function clearRooms(clearance: HotelClearance, undo: UndoStep[]): Promise<void> {
  if (clearance.roomIds.length === 0) {
    return;
  }
  const cleared = await readClearedAssignments(clearance);
  undo.push(() => putBackAssignments(cleared, clearance.roomIds));
  await deleteAssignments(clearance);
}

interface AssignmentWrite {
  assignments: AssignmentResult[];
  assignedBy: string | null;
}

async function persistAssignments(
  { assignments, assignedBy }: AssignmentWrite,
  undo: UndoStep[],
): Promise<void> {
  if (assignments.length === 0) {
    return;
  }
  const insertedAt = new Date().toISOString();
  const inserts = assignments.map((assignment) => ({
    room_availability_id: assignment.room_availability_id,
    pilgrim_id: assignment.pilgrim_id,
    assigned_by: assignedBy,
    assigned_at: insertedAt,
  }));
  const joinedRoomIds = [...new Set(inserts.map((row) => row.room_availability_id))];
  undo.push(() => removeInsertedAssignments(joinedRoomIds, insertedAt));
  const { error } = await getSupabaseAdmin().from('room_assignments').insert(inserts);
  if (error) {
    throw new Error(`Save Assignments Error: ${error.message}`);
  }
}

/**
 * The database refuses the whole insert for one pilgrim who booked another hotel meanwhile, so the
 * stays are read once more right before it.
 */
async function stillBookedHere({
  accommodationId,
  tripId,
  assignments,
}: HotelRunPlan): Promise<AssignmentResult[]> {
  const upgradeStay = await fetchUpgradeStay(accommodationId, tripId);
  const pilgrims = assignments.map((assignment) => ({ id: assignment.pilgrim_id }));
  const { pool } = planHotelRun({ pilgrims, upgradeStay, accommodationId });
  const bookedHere = new Set(pool.map((pilgrim) => pilgrim.id));
  return assignments.filter((assignment) => bookedHere.has(assignment.pilgrim_id));
}

/** Nobody gets a second room in the hotel. */
async function withoutPlacedMeanwhile(
  accommodationId: string,
  assignments: AssignmentResult[],
): Promise<AssignmentResult[]> {
  if (assignments.length === 0) {
    return assignments;
  }
  const placed = await readPilgrimIdsInHotel(accommodationId);
  return assignments.filter((assignment) => !placed.has(assignment.pilgrim_id));
}

/**
 * A partial run changes only the rooms that gain somebody, so after a drop the gender of a room
 * that receives nobody any more is left alone.
 */
function genderWritesFor(plan: HotelRunPlan, inserted: AssignmentResult[]): HotelRunPlan {
  if (plan.clearance) {
    return plan;
  }
  const joinedRoomIds = new Set(inserted.map((assignment) => assignment.room_availability_id));
  const roomGenderUpdates = plan.roomGenderUpdates.filter((update) =>
    joinedRoomIds.has(update.room_availability_id),
  );
  return { ...plan, roomGenderUpdates };
}

async function persistRoomGenderTypes(updates: RoomGenderUpdate[]): Promise<void> {
  const supabase = getSupabaseAdmin();
  for (const update of updates) {
    const { error } = await supabase
      .from('room_availability')
      .update({ gender_type: update.gender_type })
      .eq('id', update.room_availability_id);
    if (error) {
      throw new Error(`Update Room Gender Error: ${error.message}`);
    }
  }
}

function previousGendersOf({ roomGenderUpdates, currentRoomGenders }: HotelRunPlan) {
  const updatedIds = new Set(roomGenderUpdates.map((update) => update.room_availability_id));
  return currentRoomGenders.filter((room) => updatedIds.has(room.room_availability_id));
}

/** Inserts who still needs a room, writes the room genders and returns how many were inserted. */
async function placePilgrims(
  plan: HotelRunPlan,
  assignedBy: string | null,
  undo: UndoStep[],
): Promise<number> {
  const planned = plan.hasUpgradeStay ? await stillBookedHere(plan) : plan.assignments;
  const assignments = await withoutPlacedMeanwhile(plan.accommodationId, planned);
  await persistAssignments({ assignments, assignedBy }, undo);
  const writes = assignments.length < planned.length ? genderWritesFor(plan, assignments) : plan;
  undo.push(() => persistRoomGenderTypes(previousGendersOf(writes)));
  await persistRoomGenderTypes(writes.roomGenderUpdates);
  return assignments.length;
}

async function writePlan(
  plan: HotelRunPlan,
  assignedBy: string | null,
  undo: UndoStep[],
): Promise<number> {
  await addRooms(plan, undo);
  if (plan.clearance) {
    await clearRooms(plan.clearance, undo);
  }
  const placed = plan.hasPilgrims ? await placePilgrims(plan, assignedBy, undo) : 0;
  await replaceUnplacedReasons(plan.accommodationId, plan.unassigned);
  return placed;
}

/**
 * Writes the plan of one hotel and returns how many pilgrims got a room. When a write fails the
 * hotel gets its old assignment back and the error goes on to the caller.
 */
export async function applyHotelRunPlan(
  plan: HotelRunPlan,
  /** Stored as `assigned_by`; null when an admin acts through an org grant. */
  assignedBy: string | null,
): Promise<number> {
  const undo: UndoStep[] = [];
  try {
    return await writePlan(plan, assignedBy, undo);
  } catch (error) {
    await undoWrites(undo, error);
    throw error;
  }
}
