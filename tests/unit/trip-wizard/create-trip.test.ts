import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_TRIP_SCHEDULE_SETTINGS } from '@/lib/utils/trip-schedule-settings';

import { flight, stay, wizard } from './wizard-fixtures';

import type {
  CreationProgress,
  CreationServices,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/create-trip';
import type { TripCreationData } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-data';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

import {
  createTripInParts,
  NOTHING_CREATED,
} from '@/app/dashboard/organisator/reizen/nieuw/domain/create-trip';
import { defaultRoomTypes } from '@/app/dashboard/organisator/reizen/nieuw/domain/room-types';
import { tripPayloadOf } from '@/app/dashboard/organisator/reizen/nieuw/domain/trip-payload';
import { plannedTrip } from '@/app/dashboard/organisator/reizen/nieuw/domain/wizard-logistics';

// Card #853: the trip and its parts are created once, also when a part fails on the way.

const calls: string[] = [];
const trips = {
  createFlight: vi.fn(),
  createAccommodation: vi.fn(),
  createUpgradeHotel: vi.fn(),
  createTransport: vi.fn(),
};
const createTrip = vi.fn();
const saveRoomTypes = vi.fn();
const services = { createTrip, trips, saveRoomTypes } as unknown as CreationServices;

beforeEach(() => {
  calls.length = 0;
  const answering = (name: string) => async () => {
    calls.push(name);
    return { id: `${name}-${calls.length}` };
  };
  Object.entries(trips).forEach(([name, mock]) =>
    mock.mockReset().mockImplementation(answering(name)),
  );
  trips.createUpgradeHotel.mockImplementation(async () => {
    calls.push('createUpgradeHotel');
    return 'upgrade-1';
  });
  createTrip.mockReset().mockImplementation(async () => {
    calls.push('createTrip');
    return 'trip-1';
  });
  saveRoomTypes.mockReset().mockImplementation(async () => void calls.push('saveRoomTypes'));
});

const TWO_FLIGHTS = [
  flight({ arrival_time: '04:00' }),
  flight({ departure_time: '05:00', arrival_time: '06:00' }),
];

function run(
  values: Partial<TripCreationData> = {},
  progress: CreationProgress = NOTHING_CREATED,
  mode: RoomCountMode = 'from_bookings',
) {
  const latest = { progress };
  const trip = plannedTrip(
    wizard({
      cities: [stay('Medina', 4), { ...stay('Mekka', 5), upgrade_hotel_name: 'The Address' }],
      ...values,
    }),
    DEFAULT_TRIP_SCHEDULE_SETTINGS,
  );
  const result = createTripInParts({
    toCreate: { trip, mode, references: { accommodations: [], cities: [] } },
    services,
    progress,
    onProgress: (next) => {
      latest.progress = next;
    },
  });
  return { result, latest };
}

describe('createTripInParts', () => {
  it('creates the trip first and then every part in order', async () => {
    await expect(run({ heenvlucht: TWO_FLIGHTS }).result).resolves.toBe('trip-1');

    expect(calls).toEqual([
      'createTrip',
      'createFlight',
      'createFlight',
      'createFlight',
      'createAccommodation',
      'createAccommodation',
      'createUpgradeHotel',
      'createTransport',
      'createTransport',
      'createTransport',
      'saveRoomTypes',
      'saveRoomTypes',
      'saveRoomTypes',
    ]);
    expect(
      trips.createFlight.mock.calls.map(([, sent]) => [
        sent.flight_type,
        sent.leg_order,
        sent.connection_type,
      ]),
    ).toEqual([
      ['heen', 1, 'met_overstap'],
      ['heen', 2, 'met_overstap'],
      ['terug', 1, 'direct'],
    ]);
    expect(trips.createTransport.mock.calls[0][1]).not.toHaveProperty('leg');
  });

  it('links the upgrade hotel and the room types to the stay that was made', async () => {
    await run().result;
    const stayIds = await Promise.all(
      trips.createAccommodation.mock.results.map(async (made) => (await made.value).id),
    );
    expect(trips.createUpgradeHotel).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({ upgrade_of_id: stayIds[1], hotel_name: 'The Address' }),
    );
    expect(saveRoomTypes.mock.calls.map(([id]) => id)).toEqual([...stayIds, 'upgrade-1']);
  });

  it('makes no second trip and no second part after a failure halfway', async () => {
    trips.createTransport.mockRejectedValueOnce(new Error('Database error: down'));
    const first = run();
    await expect(first.result).rejects.toThrow('Database error: down');
    expect(first.latest.progress.tripId).toBe('trip-1');

    await expect(run({}, first.latest.progress).result).resolves.toBe('trip-1');

    expect(createTrip).toHaveBeenCalledTimes(1);
    expect(trips.createFlight).toHaveBeenCalledTimes(2);
    expect(trips.createAccommodation).toHaveBeenCalledTimes(2);
    expect(trips.createUpgradeHotel).toHaveBeenCalledTimes(1);
    expect(trips.createTransport).toHaveBeenCalledTimes(4);
    expect(saveRoomTypes).toHaveBeenCalledTimes(3);
  });

  it('can start again after the trip itself was refused', async () => {
    createTrip.mockRejectedValueOnce(new Error('name taken'));
    const first = run();
    await expect(first.result).rejects.toThrow('name taken');
    expect(first.latest.progress.tripId).toBeUndefined();
    expect(trips.createFlight).not.toHaveBeenCalled();
  });
});

describe('room types saved with every stay', () => {
  const room_types = defaultRoomTypes().map((type, index) => ({
    ...type,
    offered: index < 2,
    price: index === 0 ? '2.450' : '',
  }));

  it('have the price per person and no rooms while the bookings decide', async () => {
    await run({ room_types }).result;
    expect(saveRoomTypes.mock.calls[0][1]).toEqual([
      { room_type: '1-persoons', places: 1, count: 0, price_per_person: 2450 },
      { room_type: '2-persoons', places: 2, count: 0, price_per_person: null },
    ]);
  });

  it('have no price in the upgrade hotel, which is sold as an extra', async () => {
    await run({ room_types }).result;
    expect(saveRoomTypes.mock.calls[2]).toEqual([
      'upgrade-1',
      [
        { room_type: '1-persoons', places: 1, count: 0 },
        { room_type: '2-persoons', places: 2, count: 0 },
      ],
    ]);
  });

  it('are left to the organizer in the upgrade hotel when the numbers are fixed', async () => {
    await run({ room_types }, NOTHING_CREATED, 'fixed').result;
    expect(saveRoomTypes).toHaveBeenCalledTimes(2);
  });

  it('have no price on a Hajj trip', async () => {
    await run({ room_types, trip_type: 'hajj' }).result;
    expect(saveRoomTypes.mock.calls[0][1][0]).not.toHaveProperty('price_per_person');
  });
});

describe('tripPayloadOf', () => {
  it('counts both days, trims the name and always says the room count mode', () => {
    const trip = wizard({ trip_name: ' Umrah ', start_date: '2027-01-16', end_date: '2027-01-24' });
    const now = new Date('2026-12-31T10:00:00Z');
    expect(tripPayloadOf({ trip, guideName: null, mode: 'from_bookings', now })).toMatchObject({
      trip_name: 'Umrah',
      trip_code: expect.stringMatching(/^UMR20261231\d{6}$/),
      day_count: 9,
      city_count: 2,
      lead_guide_id: null,
      room_count_mode: 'from_bookings',
    });
  });
});
