import { reportRepositoryError } from '@/lib/observability/report-error';
import { REFUSAL_DUTCH_TEXT } from '@/lib/services/trip/trip-refusals';

import { fetchAssignmentTripPilgrim, needsBed } from './manual-assignment-context';
import { assignPilgrimToRoom, loadContextSources } from './manual-room-assignment-service';
import { fetchMirrorRooms, fetchPilgrimHotel, fetchTripStayHotels } from './mirror-move-hotels';
import { describeSituation, planMirrorMove } from './mirror-move-plan';
import { takePilgrimOutOfHotel } from './mirror-move-take-out';

import type { PilgrimHotel, TripStayHotel } from './mirror-move-hotels';
import type { MirrorPilgrim, MirrorPlan, MoveSituation } from './mirror-move-plan';
import type { MirrorMoveOutcome, MirrorMoveResult } from './mirror-move-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Card #866: "Ook in de andere hotels". Runs after a move by hand succeeded and copies the new
 * situation of the pilgrim in that hotel to their hotel in every other city. Each hotel is one
 * write with its own checks; one that refuses stays as it is and says why.
 */

export interface MirrorMoveRequest {
  tripId: string;
  /** The hotel where the organizer made the move. */
  accommodationId: string;
  pilgrimId: string;
  /** Session client of the caller: the database checks the organizer on every write. */
  userClient: SupabaseClient;
  assignedBy: string | null;
}

interface MirrorMove {
  request: MirrorMoveRequest;
  pilgrim: MirrorPilgrim;
  situation: MoveSituation;
}

type HotelOutcome = Pick<MirrorMoveResult, 'status' | 'reason'>;

const notPossible = (reason: string): HotelOutcome => ({ status: 'not_possible', reason });

async function fetchMirrorPilgrim({
  tripId,
  pilgrimId,
}: MirrorMoveRequest): Promise<MirrorPilgrim | null> {
  const tripPilgrim = await fetchAssignmentTripPilgrim(tripId, pilgrimId);
  return tripPilgrim
    ? {
        id: pilgrimId,
        gender: tripPilgrim.gender,
        needsBed: needsBed(tripPilgrim.room_type_booked),
      }
    : null;
}

/**
 * The pilgrim's situation in the hotel of the move. Null when they have a room in the other hotel
 * of the same stay: a move between the standard and the upgrade hotel is for that city only.
 */
async function loadSituation(
  { accommodationId, pilgrimId }: MirrorMoveRequest,
  stay: TripStayHotel[],
): Promise<MoveSituation | null> {
  const situation = describeSituation(pilgrimId, await fetchMirrorRooms(accommodationId));
  if (situation.kind !== 'unplaced') {
    return situation;
  }
  const otherHotels = stay.filter((hotel) => hotel.accommodationId !== accommodationId);
  const rooms = await Promise.all(
    otherHotels.map((hotel) => fetchMirrorRooms(hotel.accommodationId)),
  );
  return describeSituation(pilgrimId, rooms.flat()).kind === 'unplaced' ? situation : null;
}

async function moveToRoom(
  roomAvailabilityId: string,
  { otherHotelConfirmed }: PilgrimHotel,
  { pilgrimId, userClient, assignedBy }: MirrorMoveRequest,
): Promise<string | null> {
  const sources = await loadContextSources(roomAvailabilityId, pilgrimId);
  if (!sources) {
    return REFUSAL_DUTCH_TEXT.generic;
  }
  const result = await assignPilgrimToRoom(
    { roomAvailabilityId, pilgrimId, userClient, assignedBy, otherHotelConfirmed },
    sources,
  );
  return result.ok ? null : result.error;
}

function takeOut(
  roomIds: string[],
  { accommodationId }: PilgrimHotel,
  { pilgrimId, userClient, accommodationId: sourceAccommodationId }: MirrorMoveRequest,
): Promise<string | null> {
  return takePilgrimOutOfHotel({
    pilgrimId,
    accommodationId,
    roomIds,
    sourceAccommodationId,
    userClient,
  });
}

async function applyPlan(
  plan: MirrorPlan,
  hotel: PilgrimHotel,
  request: MirrorMoveRequest,
): Promise<HotelOutcome> {
  if (plan.kind === 'unchanged' || plan.kind === 'skipped_not_assigned') {
    return { status: plan.kind };
  }
  if (plan.kind === 'not_possible') {
    return notPossible(plan.reason);
  }
  const refusal =
    plan.kind === 'move'
      ? await moveToRoom(plan.roomId, hotel, request)
      : await takeOut(plan.roomIds, hotel, request);
  return refusal === null ? { status: 'moved' } : notPossible(refusal);
}

async function mirrorInHotel(
  hotel: PilgrimHotel,
  { request, pilgrim, situation }: MirrorMove,
): Promise<HotelOutcome> {
  const rooms = await fetchMirrorRooms(hotel.accommodationId);
  return applyPlan(planMirrorMove(situation, pilgrim, rooms), hotel, request);
}

/** One stay of the trip; a failure here does not stop the other cities. */
async function mirrorInStay(
  stayId: string,
  hotels: TripStayHotel[],
  move: MirrorMove,
): Promise<MirrorMoveResult> {
  const { tripId, pilgrimId } = move.request;
  let hotel: PilgrimHotel = { accommodationId: stayId, otherHotelConfirmed: false };
  let outcome: HotelOutcome;
  try {
    hotel = await fetchPilgrimHotel(pilgrimId, stayId, tripId);
    outcome = await mirrorInHotel(hotel, move);
  } catch (error) {
    reportRepositoryError('mirror-move.hotel', error);
    outcome = notPossible(REFUSAL_DUTCH_TEXT.generic);
  }
  const { accommodationId } = hotel;
  const hotelName =
    hotels.find((entry) => entry.accommodationId === accommodationId)?.hotelName ?? '';
  return { accommodationId, hotelName, ...outcome };
}

async function mirrorInOtherStays(
  hotels: TripStayHotel[],
  ownStayId: string | undefined,
  move: MirrorMove,
): Promise<MirrorMoveResult[]> {
  const stayIds = new Set(hotels.map((hotel) => hotel.stayId));
  const results: MirrorMoveResult[] = [];
  for (const stayId of [...stayIds].filter((id) => id !== ownStayId)) {
    results.push(await mirrorInStay(stayId, hotels, move));
  }
  return results;
}

/** The caller has checked that the organizer may change this trip and that it is not archived. */
export async function mirrorPilgrimMove(request: MirrorMoveRequest): Promise<MirrorMoveOutcome> {
  const [pilgrim, hotels] = await Promise.all([
    fetchMirrorPilgrim(request),
    fetchTripStayHotels(request.tripId),
  ]);
  if (!pilgrim) {
    return { hotels: [], error: REFUSAL_DUTCH_TEXT.forbidden };
  }
  const isMovedHotel = (hotel: TripStayHotel) => hotel.accommodationId === request.accommodationId;
  const ownStayId = hotels.find(isMovedHotel)?.stayId;
  const ownStay = hotels.filter((hotel) => hotel.stayId === ownStayId);
  const situation = await loadSituation(request, ownStay);
  return {
    hotels: situation
      ? await mirrorInOtherStays(hotels, ownStayId, { request, pilgrim, situation })
      : [],
  };
}
