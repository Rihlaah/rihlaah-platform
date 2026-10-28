import { beforeEach, describe, expect, it, vi } from 'vitest';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// tripService.updateAccommodation() writes through the browser client. Card
// #249: a hotel change on an accommodation must rewrite the trip's transport
// routes that name the old hotel, because `trip_transport.route_name` is free
// text with no link back to the accommodation.

const ACCOMMODATION_ID = '00000000-0000-0000-0000-0000000000aa';
const TRIP_ID = '00000000-0000-0000-0000-0000000000bb';
const OLD_HOTEL = 'Sofitel Tetouane';
const NEW_HOTEL = 'Test Hotel';
const AIRPORT = 'Jeddah - King Abdulaziz International Airport';

type Row = Record<string, unknown>;

let tripStatus = 'planned';
let storedAccommodation: Row = { trip_id: TRIP_ID, hotel_name: OLD_HOTEL };
let transportRows: { id: string; route_name: string }[] = [];

const accommodationUpdateMock = vi.fn<(payload: Row, filters: Row) => void>();
const transportUpdateMock = vi.fn<(transportId: unknown, payload: Row) => void>();
const tablesTouched: string[] = [];

type QueryResult = { data: unknown; error: null };
type QueryHandler = (payload: Row, filters: Row) => QueryResult;

const queryHandlers: Record<string, QueryHandler> = {
  'trips.select': () => ({ data: { status: tripStatus }, error: null }),
  'trip_accommodations.select': () => ({ data: storedAccommodation, error: null }),
  'trip_accommodations.update': (payload, filters) => {
    accommodationUpdateMock(payload, filters);
    return { data: { id: filters.id, ...payload }, error: null };
  },
  'trip_transport.select': () => ({ data: transportRows, error: null }),
  'trip_transport.update': (payload, filters) => {
    transportUpdateMock(filters.id, payload);
    return { data: null, error: null };
  },
};

function resolveQuery(table: string, op: string, payload: Row | undefined, filters: Row) {
  const handler = queryHandlers[`${table}.${op}`];
  if (!handler) {
    throw new Error(`Unexpected query: ${table}.${op}`);
  }
  return handler(payload ?? {}, filters);
}

// Chainable stand-in for `.select(...).eq(...).single()`,
// `.update(...).eq(...).select().single()` and the thenable list shapes.
function makeChain(table: string, op: string, payload?: Row) {
  const filters: Row = {};
  const chain = {
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    select: () => chain,
    single: () => Promise.resolve(resolveQuery(table, op, payload, filters)),
    then: (
      resolve: (value: { data: unknown; error: unknown }) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(resolveQuery(table, op, payload, filters)).then(resolve, reject),
  };
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      tablesTouched.push(table);
      return {
        select: () => makeChain(table, 'select'),
        update: (payload: Row) => makeChain(table, 'update', payload),
      };
    },
  },
}));

beforeEach(() => {
  accommodationUpdateMock.mockClear();
  transportUpdateMock.mockClear();
  tablesTouched.length = 0;
  tripStatus = 'planned';
  storedAccommodation = { trip_id: TRIP_ID, hotel_name: OLD_HOTEL };
  transportRows = [
    { id: 'arrival', route_name: `${AIRPORT} > ${OLD_HOTEL}` },
    { id: 'departure', route_name: `${OLD_HOTEL} > Station Tetouane` },
    { id: 'train', route_name: 'Station Tetouane > Station Casablanca' },
  ];
});

async function importRepository() {
  return import('@/lib/repositories/trip-repository');
}

describe('tripService.updateAccommodation transport route sync', () => {
  it('rewrites every transport route that names the old hotel', async () => {
    const { tripService } = await importRepository();

    await tripService.updateAccommodation(ACCOMMODATION_ID, { hotel_name: NEW_HOTEL });

    expect(accommodationUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ hotel_name: NEW_HOTEL }),
      { id: ACCOMMODATION_ID },
    );
    expect(transportUpdateMock).toHaveBeenCalledTimes(2);
    expect(transportUpdateMock).toHaveBeenCalledWith(
      'arrival',
      expect.objectContaining({ route_name: `${AIRPORT} > ${NEW_HOTEL}` }),
    );
    expect(transportUpdateMock).toHaveBeenCalledWith(
      'departure',
      expect.objectContaining({ route_name: `${NEW_HOTEL} > Station Tetouane` }),
    );
  });

  it('stamps updated_at on every rewritten route', async () => {
    const { tripService } = await importRepository();

    await tripService.updateAccommodation(ACCOMMODATION_ID, { hotel_name: NEW_HOTEL });

    for (const [, payload] of transportUpdateMock.mock.calls) {
      expect(typeof payload.updated_at).toBe('string');
    }
  });

  it('leaves transport alone when the payload does not touch the hotel', async () => {
    const { tripService } = await importRepository();

    await tripService.updateAccommodation(ACCOMMODATION_ID, { check_in_date: '2026-10-01' });

    expect(accommodationUpdateMock).toHaveBeenCalledTimes(1);
    expect(tablesTouched).not.toContain('trip_transport');
    expect(transportUpdateMock).not.toHaveBeenCalled();
  });

  it('leaves transport alone when the hotel name is unchanged', async () => {
    const { tripService } = await importRepository();

    await tripService.updateAccommodation(ACCOMMODATION_ID, { hotel_name: OLD_HOTEL });

    expect(tablesTouched).not.toContain('trip_transport');
    expect(transportUpdateMock).not.toHaveBeenCalled();
  });

  it('writes nothing to transport when no route names the old hotel', async () => {
    storedAccommodation = { trip_id: TRIP_ID, hotel_name: 'Hilton Mekka' };
    const { tripService } = await importRepository();

    await tripService.updateAccommodation(ACCOMMODATION_ID, { hotel_name: NEW_HOTEL });

    expect(transportUpdateMock).not.toHaveBeenCalled();
  });

  it('refuses the whole update for an archived trip', async () => {
    tripStatus = 'archived';
    const { tripService } = await importRepository();

    await expect(
      tripService.updateAccommodation(ACCOMMODATION_ID, { hotel_name: NEW_HOTEL }),
    ).rejects.toThrow('gearchiveerd');

    expect(accommodationUpdateMock).not.toHaveBeenCalled();
    expect(transportUpdateMock).not.toHaveBeenCalled();
  });
});
