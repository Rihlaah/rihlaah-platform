import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { planHotelRun } from './hotel-stays';
import { replaceUnplacedReasons } from './unplaced-reasons-store';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { HotelClearance, HotelRunPlan } from './hotel-run-planner';
import type { AssignmentResult, RoomGenderUpdate } from './types';

/** Step 3 of an automatic run (card #865): the only step that writes. */

async function clearRooms({ roomIds, keptPilgrimIds }: HotelClearance): Promise<void> {
  if (roomIds.length === 0) {
    return;
  }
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

async function persistAssignments(
  assignments: AssignmentResult[],
  assignedBy: string | null,
): Promise<void> {
  if (assignments.length === 0) {
    return;
  }
  const supabase = getSupabaseAdmin();
  const inserts = assignments.map((assignment) => ({
    room_availability_id: assignment.room_availability_id,
    pilgrim_id: assignment.pilgrim_id,
    assigned_by: assignedBy,
  }));
  const { error } = await supabase.from('room_assignments').insert(inserts);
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

export async function applyHotelRunPlan(
  plan: HotelRunPlan,
  /** Stored as `assigned_by`; null when an admin acts through an org grant. */
  assignedBy: string | null,
): Promise<void> {
  if (plan.clearance) {
    await clearRooms(plan.clearance);
  }
  if (plan.hasPilgrims) {
    const toInsert = plan.hasUpgradeStay ? await stillBookedHere(plan) : plan.assignments;
    await persistAssignments(toInsert, assignedBy);
    await persistRoomGenderTypes(plan.roomGenderUpdates);
  }
  await replaceUnplacedReasons(plan.accommodationId, plan.unassigned);
}
