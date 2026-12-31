import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  putBackAssignments,
  readClearedAssignments,
  removeInsertedAssignments,
  undoWrites,
} from './hotel-run-restore';
import { planHotelRun } from './hotel-stays';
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
  undo.push(() => putBackAssignments(cleared));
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

async function writePlan(
  plan: HotelRunPlan,
  assignedBy: string | null,
  undo: UndoStep[],
): Promise<number> {
  let assignments: AssignmentResult[] = [];
  if (plan.clearance) {
    await clearRooms(plan.clearance, undo);
  }
  if (plan.hasPilgrims) {
    assignments = plan.hasUpgradeStay ? await stillBookedHere(plan) : plan.assignments;
    await persistAssignments({ assignments, assignedBy }, undo);
    undo.push(() => persistRoomGenderTypes(previousGendersOf(plan)));
    await persistRoomGenderTypes(plan.roomGenderUpdates);
  }
  await replaceUnplacedReasons(plan.accommodationId, plan.unassigned);
  return assignments.length;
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
