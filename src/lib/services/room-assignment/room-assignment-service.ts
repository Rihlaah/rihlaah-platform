import { sendAlert } from '@/lib/monitoring/alert';
import {
  REFUSAL_DUTCH_TEXT,
  TRIP_ARCHIVED_CODE,
  TRIP_ARCHIVED_MESSAGE,
} from '@/lib/services/trip/trip-refusals';

import { fetchPilgrims, loadHotelRunInputs } from './hotel-run-loader';
import { planHotelAssignment } from './hotel-run-planner';
import { applyHotelRunPlan } from './hotel-run-writer';
import { listKeptPilgrims } from './hotel-stays';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { HotelRunPlan } from './hotel-run-planner';
import type { RoomAssignmentOutcome, RoomAssignmentRunMode } from './types';

function buildEmptyOutcome(): RoomAssignmentOutcome {
  return {
    success: true,
    message: REFUSAL_DUTCH_TEXT.noPilgrimsToAssign,
    assignedPilgrims: 0,
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    rooms: [],
    errors: [],
  };
}

const ACCESS_DENIED_ERROR = REFUSAL_DUTCH_TEXT.noRoomAccess;

/**
 * The outcome for a caller who may not run the assignment (card #283):
 * nothing was wiped or written. `message` carries the guard's public reason
 * ('Unauthorized' / 'Forbidden'); `errors` the user-facing text.
 */
export function buildDeniedOutcome(reason: string): RoomAssignmentOutcome {
  return {
    success: false,
    message: reason,
    assignedPilgrims: 0,
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    rooms: [],
    errors: [ACCESS_DENIED_ERROR],
  };
}

/** The outcome for a run mode that does not exist (card #865): nothing was read or written. */
export function buildInvalidModeOutcome(): RoomAssignmentOutcome {
  return { ...buildDeniedOutcome('INVALID_RUN_MODE'), errors: [REFUSAL_DUTCH_TEXT.generic] };
}

/** The outcome on an archived trip (card #467): nothing was wiped or written. */
export function buildArchivedOutcome(): RoomAssignmentOutcome {
  return { ...buildDeniedOutcome(TRIP_ARCHIVED_CODE), errors: [TRIP_ARCHIVED_MESSAGE] };
}

function buildSuccessOutcome(plan: HotelRunPlan): RoomAssignmentOutcome {
  return {
    success: true,
    assignedPilgrims: plan.assignments.length,
    unassignedPilgrims: plan.unassigned.map((reason) => reason.pilgrim_id),
    unassignedPilgrimsWithReasons: plan.unassigned,
    rooms: plan.offeredRoomIds,
    errors: [],
  };
}

export interface KeptPilgrimName {
  pilgrimId: string;
  firstName: string;
  lastName: string;
  bookedAccommodationId: string;
  actualAccommodationId: string;
}

/**
 * Card #803: who a new run of this stay leaves in another hotel than booked. The caller checks
 * the organizer's access to the accommodation first.
 */
export async function fetchKeptPilgrims(
  accommodationId: string,
  tripId: string,
): Promise<KeptPilgrimName[]> {
  const [upgradeStay, pilgrims] = await Promise.all([
    fetchUpgradeStay(accommodationId, tripId),
    fetchPilgrims(tripId),
  ]);
  return listKeptPilgrims(pilgrims, upgradeStay).map(({ pilgrim, ...hotels }) => ({
    pilgrimId: pilgrim.id,
    firstName: pilgrim.first_name,
    lastName: pilgrim.last_name,
    ...hotels,
  }));
}

export interface AutomaticRoomAssignmentRequest {
  accommodationId: string;
  tripId: string;
  /** Stored as `assigned_by`; null when an admin acts through an org grant. */
  assignedBy: string | null;
  mode?: RoomAssignmentRunMode;
}

/** One automatic run of one hotel: load, plan, apply. Nothing is cleared before the plan is there. */
export async function performAutomaticRoomAssignment({
  accommodationId,
  tripId,
  assignedBy,
  mode = 'rebuild',
}: AutomaticRoomAssignmentRequest): Promise<RoomAssignmentOutcome> {
  try {
    const plan = planHotelAssignment(await loadHotelRunInputs(accommodationId, tripId, mode));
    await applyHotelRunPlan(plan, assignedBy);
    return plan.hasPilgrims ? buildSuccessOutcome(plan) : buildEmptyOutcome();
  } catch (error) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.run-automatic-room-assignment.unhandled',
      title: 'Unhandled error running automatic room assignment',
      tripId,
      context: { accommodationId },
    });
    throw error;
  }
}
