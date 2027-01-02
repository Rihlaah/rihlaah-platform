// Creates the trip and then its parts one by one (card #853). Every finished part is remembered, so
// a second attempt goes on where the first one stopped and never makes the trip twice.

import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';
import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import { roomTypeRowsOf } from './room-types';
import { flightPayloadsOf, stayPayloadOf, upgradePayloadOf } from './trip-payload';

import type { RoomTypeRow } from './room-types';
import type { HotelReferences } from './trip-payload';
import type { TripCreationData } from './wizard-data';
import type { tripService } from '@/lib/database';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

export interface CreationProgress {
  /** Set once the trip exists. */
  tripId?: string;
  /** Finished parts with the id of the row they made. */
  saved: Record<string, string>;
}

export const NOTHING_CREATED: CreationProgress = { saved: {} };

export interface CreationServices {
  /** Creates the trip row and answers its id. */
  createTrip: () => Promise<string>;
  trips: Pick<
    typeof tripService,
    'createFlight' | 'createAccommodation' | 'createUpgradeHotel' | 'createTransport'
  >;
  saveRoomTypes: (accommodationId: string, rows: RoomTypeRow[]) => Promise<void>;
}

interface TripToCreate {
  trip: TripCreationData;
  mode: RoomCountMode;
  references: HotelReferences;
}

interface CreationPart {
  key: string;
  save: (tripId: string, saved: Record<string, string>) => Promise<string>;
}

const DONE = 'done';
const stayKey = (index: number): string => `stay-${index}`;
const upgradeKey = (index: number): string => `upgrade-${index}`;

function flightParts({ trip }: TripToCreate, { trips }: CreationServices): CreationPart[] {
  const flights = [...flightPayloadsOf(trip, 'heen'), ...flightPayloadsOf(trip, 'terug')];
  return flights.map((flight) => ({
    key: `flight-${flight.flight_type}-${flight.leg_order}`,
    save: async (tripId) => (await trips.createFlight(tripId, flight)).id,
  }));
}

function stayParts(
  { trip, references }: TripToCreate,
  { trips }: CreationServices,
): CreationPart[] {
  return trip.cities.flatMap((stay, index) => {
    const standard: CreationPart = {
      key: stayKey(index),
      save: async (tripId) =>
        (await trips.createAccommodation(tripId, stayPayloadOf(stay, references))).id,
    };
    const upgrade: CreationPart = {
      key: upgradeKey(index),
      save: async (tripId, saved) => {
        const payload = upgradePayloadOf(stay, saved[stayKey(index)], references);
        return trips.createUpgradeHotel(tripId, payload);
      },
    };
    return stay.upgrade_hotel_name ? [standard, upgrade] : [standard];
  });
}

function transportParts({ trip }: TripToCreate, { trips }: CreationServices): CreationPart[] {
  return trip.transport.map(({ leg: _leg, ...record }, index) => ({
    key: `transport-${index}`,
    save: async (tripId) => (await trips.createTransport(tripId, record)).id,
  }));
}

/** The room types of the hotel that was made under `hotelKey`. */
function roomPart(
  hotelKey: string,
  rows: RoomTypeRow[],
  { saveRoomTypes }: CreationServices,
): CreationPart {
  return {
    key: `rooms-${hotelKey}`,
    save: async (_tripId, saved) => {
      await saveRoomTypes(saved[hotelKey], rows);
      return DONE;
    },
  };
}

/**
 * An upgrade hotel has no price per room type: its price is the extra of the booking. It gets the
 * room types only when the bookings decide, because the automatic assignment skips a hotel without
 * them. Otherwise nobody knows yet how many rooms it has.
 */
function roomParts({ trip, mode }: TripToCreate, services: CreationServices): CreationPart[] {
  const hasPrices = trip.trip_type !== HAJJ_TRIP_TYPE;
  const offers = trip.room_types;
  const standardRows = roomTypeRowsOf({ offers, mode, hasPrices });
  const upgradeRows = roomTypeRowsOf({ offers, mode, hasPrices: false });
  return trip.cities.flatMap((stay, index) => {
    const standard = roomPart(stayKey(index), standardRows, services);
    const needsUpgradeRooms = Boolean(stay.upgrade_hotel_name) && bookingsDecideRooms(mode);
    return needsUpgradeRooms
      ? [standard, roomPart(upgradeKey(index), upgradeRows, services)]
      : [standard];
  });
}

interface CreationRun {
  toCreate: TripToCreate;
  services: CreationServices;
  progress: CreationProgress;
  /** Called after every part, so the progress survives a failure or a closed tab. */
  onProgress: (progress: CreationProgress) => void;
}

/** Answers the id of the trip; throws the error of the first part that fails. */
export async function createTripInParts(run: CreationRun): Promise<string> {
  const { toCreate, services, onProgress } = run;
  let { progress } = run;
  const advance = (next: CreationProgress): void => {
    progress = next;
    onProgress(next);
  };
  const tripId = progress.tripId ?? (await services.createTrip());
  advance({ ...progress, tripId });
  const parts = [flightParts, stayParts, transportParts, roomParts].flatMap((partsOf) =>
    partsOf(toCreate, services),
  );
  for (const part of parts) {
    if (!(part.key in progress.saved)) {
      const id = await part.save(tripId, progress.saved);
      advance({ tripId, saved: { ...progress.saved, [part.key]: id || DONE } });
    }
  }
  return tripId;
}
