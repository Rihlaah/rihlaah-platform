import { sendAlert } from '@/lib/monitoring/alert';

import { loadHotelRunInputs } from './hotel-run-loader';
import { HotelNotRestoredError } from './hotel-run-restore';
import { applyHotelRunPlan } from './hotel-run-writer';
import { fetchTripRunHotels } from './trip-run-hotels';
import { planTripHotels } from './trip-run-planner';

import type { HotelRunInputs } from './hotel-run-loader';
import type { TripRunHotelRow } from './trip-run-hotels';
import type { HotelPlanAttempt } from './trip-run-planner';
import type { HotelRunResult, TripRunOutcome } from './trip-run-types';
import type { RoomAssignmentRunMode } from './types';

/**
 * Card #866: one automatic run for all hotels of a trip. Every hotel is loaded and planned before
 * anything is written; then the hotels are written one by one, and one that fails keeps its old
 * assignment while the others go on.
 */

export interface TripRoomAssignmentRequest {
  tripId: string;
  /** Stored as `assigned_by`; null when an admin acts through an org grant. */
  assignedBy: string | null;
  mode: RoomAssignmentRunMode;
}

type AttemptsByHotel = Map<string, HotelPlanAttempt>;
type LoadAttempt = { inputs: HotelRunInputs } | { error: unknown };

async function tryLoadHotel(
  { accommodationId }: TripRunHotelRow,
  { tripId, mode }: TripRoomAssignmentRequest,
): Promise<LoadAttempt> {
  try {
    return { inputs: await loadHotelRunInputs(accommodationId, tripId, mode) };
  } catch (error) {
    return { error };
  }
}

async function planHotels(
  hotels: TripRunHotelRow[],
  request: TripRoomAssignmentRequest,
): Promise<AttemptsByHotel> {
  const loads = await Promise.all(hotels.map((hotel) => tryLoadHotel(hotel, request)));
  const attempts = planTripHotels(loads.flatMap((load) => ('inputs' in load ? [load.inputs] : [])));
  loads.forEach((load, index) => {
    if ('error' in load) {
      attempts.set(hotels[index].accommodationId, load);
    }
  });
  return attempts;
}

function resultOf(
  { accommodationId, hotelName }: TripRunHotelRow,
  result: Pick<HotelRunResult, 'status'> & Partial<HotelRunResult>,
): HotelRunResult {
  return { accommodationId, hotelName, assigned: 0, unplaced: [], ...result };
}

async function reportFailedHotel(
  hotel: TripRunHotelRow,
  tripId: string,
  error: unknown,
): Promise<HotelRunResult> {
  const restoreFailed = error instanceof HotelNotRestoredError;
  console.error('[trip-run] a hotel could not be assigned', hotel.accommodationId, error);
  await sendAlert({
    severity: 'P3',
    eventKey: 'actions.run-automatic-room-assignment.hotel-failed',
    title: 'Automatic room assignment failed for one hotel of a trip',
    tripId,
    context: { accommodationId: hotel.accommodationId, restoreFailed },
  });
  return resultOf(hotel, { status: 'failed', ...(restoreFailed ? { restoreFailed } : {}) });
}

async function applyAttempt(
  hotel: TripRunHotelRow,
  attempt: HotelPlanAttempt,
  { tripId, assignedBy }: TripRoomAssignmentRequest,
): Promise<HotelRunResult> {
  try {
    if ('error' in attempt) {
      throw attempt.error;
    }
    const assigned = await applyHotelRunPlan(attempt.plan, assignedBy);
    return resultOf(hotel, { status: 'assigned', assigned, unplaced: attempt.plan.unassigned });
  } catch (error) {
    return reportFailedHotel(hotel, tripId, error);
  }
}

async function runHotels(request: TripRoomAssignmentRequest): Promise<HotelRunResult[]> {
  const hotels = await fetchTripRunHotels(request.tripId);
  const attempts = await planHotels(
    hotels.filter((hotel) => hotel.hasAvailability),
    request,
  );
  const results: HotelRunResult[] = [];
  for (const hotel of hotels) {
    const attempt = attempts.get(hotel.accommodationId);
    results.push(
      attempt
        ? await applyAttempt(hotel, attempt, request)
        : resultOf(hotel, { status: 'skipped_no_availability' }),
    );
  }
  return results;
}

export async function performTripRoomAssignment(
  request: TripRoomAssignmentRequest,
): Promise<TripRunOutcome> {
  try {
    const hotels = await runHotels(request);
    return { success: hotels.every((hotel) => hotel.status !== 'failed'), hotels, errors: [] };
  } catch (error) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'actions.run-automatic-room-assignment.unhandled',
      title: 'Unhandled error running automatic room assignment',
      tripId: request.tripId,
    });
    throw error;
  }
}
