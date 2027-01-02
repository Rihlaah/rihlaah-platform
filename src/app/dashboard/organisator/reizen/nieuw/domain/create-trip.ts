// Creates the trip and then its parts one by one (card #853). Every finished part is remembered, so
// a second attempt goes on where the first one stopped and never makes the trip twice.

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
      key: `upgrade-${index}`,
      save: async (tripId, saved) => {
        const payload = upgradePayloadOf(stay, saved[stayKey(index)], references);
        await trips.createUpgradeHotel(tripId, payload);
        return DONE;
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

/** Upgrade hotels get no room types: their price is the extra of the booking. */
function roomParts({ trip, mode }: TripToCreate, services: CreationServices): CreationPart[] {
  const hasPrices = trip.trip_type !== HAJJ_TRIP_TYPE;
  const rows = roomTypeRowsOf({ offers: trip.room_types, mode, hasPrices });
  return trip.cities.map((_, index) => ({
    key: `rooms-${index}`,
    save: async (_tripId, saved) => {
      await services.saveRoomTypes(saved[stayKey(index)], rows);
      return DONE;
    },
  }));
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
