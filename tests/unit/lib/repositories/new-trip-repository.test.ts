import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #853: the trips that can be copied, and the room types with their price.

interface Answer {
  data: unknown;
  error: { message: string } | null;
}

const mocks = vi.hoisted(() => ({
  answers: [] as unknown[],
  calls: [] as Array<[string, ...unknown[]]>,
  upsert: vi.fn(),
  getByAccommodationId: vi.fn(),
}));

vi.mock('@/lib/supabase/client', () => {
  const query: unknown = new Proxy(
    {},
    {
      get: (_, method: string) => {
        if (method === 'then') {
          const answer = mocks.answers.shift();
          return (resolve: (value: unknown) => void) => resolve(answer);
        }
        return (...args: unknown[]) => {
          mocks.calls.push([method, ...args]);
          return query;
        };
      },
    },
  );
  return { supabase: query };
});
vi.mock('@/lib/repositories/room-repository', () => ({
  roomTypeCountsService: {
    upsert: mocks.upsert,
    getByAccommodationId: mocks.getByAccommodationId,
  },
}));

const { newTripService } = await import('@/lib/repositories/new-trip-repository');

const answerWith = (...answers: Answer[]) => mocks.answers.push(...answers);
const argumentsOf = (method: string) =>
  mocks.calls.filter(([name]) => name === method).map(([, ...args]) => args);

beforeEach(() => {
  mocks.answers.length = 0;
  mocks.calls.length = 0;
  mocks.upsert.mockReset().mockResolvedValue([]);
});

describe('getCopyableTrips', () => {
  it('lists the cities in travel order without the upgrade hotels', async () => {
    answerWith({
      data: [
        {
          id: 'trip-1',
          trip_name: '5 t/m 13 december (Saudia)',
          trip_accommodations: [
            { city: 'Mekka', check_in_date: '2026-12-09', upgrade_of_id: null },
            { city: 'Medina', check_in_date: '2026-12-05', upgrade_of_id: null },
            { city: 'Medina', check_in_date: '2026-12-05', upgrade_of_id: 'stay-1' },
          ],
          trip_flights: [{ id: 'f1' }, { id: 'f2' }, { id: 'f3' }],
        },
        { id: 'trip-2', trip_name: 'Leeg', trip_accommodations: null, trip_flights: null },
      ],
      error: null,
    });

    expect(await newTripService.getCopyableTrips('org-1', ['umrah'])).toEqual([
      {
        id: 'trip-1',
        trip_name: '5 t/m 13 december (Saudia)',
        cities: ['Medina', 'Mekka'],
        flightCount: 3,
      },
      { id: 'trip-2', trip_name: 'Leeg', cities: [], flightCount: 0 },
    ]);
  });

  it('asks only for trips of this organization and these types', async () => {
    answerWith({ data: [], error: null });

    await newTripService.getCopyableTrips('org-1', ['umrah']);

    expect(argumentsOf('eq')).toEqual([['organization_id', 'org-1']]);
    expect(argumentsOf('in')).toEqual([['type', ['umrah']]]);
  });

  it('fails when the trips cannot be read', async () => {
    answerWith({ data: null, error: { message: 'down' } });

    await expect(newTripService.getCopyableTrips('org-1', ['umrah'])).rejects.toThrow('down');
  });
});

describe('saveRoomTypes', () => {
  const DOUBLE = { room_type: 'Tweepersoonskamer', places: 2, count: 0 };

  it('saves the price and makes the type bookable', async () => {
    answerWith({ data: [{ id: 'row-1' }], error: null });

    await newTripService.saveRoomTypes('stay-1', [{ ...DOUBLE, price_per_person: 1950 }]);

    expect(mocks.upsert).toHaveBeenCalledWith('stay-1', [DOUBLE]);
    expect(argumentsOf('update')[0][0]).toMatchObject({
      price_per_person: 1950,
      is_bookable: true,
    });
  });

  it('keeps a type without a price out of the bookings', async () => {
    answerWith({ data: [{ id: 'row-1' }], error: null });

    await newTripService.saveRoomTypes('stay-1', [{ ...DOUBLE, price_per_person: null }]);

    expect(argumentsOf('update')[0][0]).toMatchObject({
      price_per_person: null,
      is_bookable: false,
    });
  });

  it('leaves the price of a trip without prices alone', async () => {
    await newTripService.saveRoomTypes('stay-1', [DOUBLE]);

    expect(argumentsOf('update')).toEqual([]);
  });

  it('fails when the price was refused without an error', async () => {
    answerWith({ data: [], error: null });

    await expect(
      newTripService.saveRoomTypes('stay-1', [{ ...DOUBLE, price_per_person: 1950 }]),
    ).rejects.toThrow('no price saved');
  });
});

describe('copyRoomTypes', () => {
  it('copies the types and places, without rooms or prices', async () => {
    mocks.getByAccommodationId.mockResolvedValue([
      { room_type: '2-persoons', places: 2, count: 7, price_per_person: 1950 },
    ]);

    await newTripService.copyRoomTypes('stay-1', 'upgrade-1');

    expect(mocks.getByAccommodationId).toHaveBeenCalledWith('stay-1');
    expect(mocks.upsert).toHaveBeenCalledWith('upgrade-1', [
      { room_type: '2-persoons', places: 2, count: 0 },
    ]);
    expect(argumentsOf('update')).toEqual([]);
  });
});
