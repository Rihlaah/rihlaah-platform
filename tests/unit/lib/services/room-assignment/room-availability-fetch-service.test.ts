import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOMMODATION_ID = 'accom-1';

const rooms = [
  {
    id: 'r-101',
    room_number: '101',
    assignments: [{ id: 'a-1', pilgrim: { first_name: 'Ahmed' } }],
  },
  { id: 'r-102', room_number: '102', assignments: [] },
];

interface QueryResult {
  data: typeof rooms | null;
  error: { message: string } | null;
}

const orderMock = vi.fn();
const eqMock = vi.fn();

function makeRoomAvailabilityBuilder(result: QueryResult) {
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      eqMock(column, value);
      return builder;
    },
    order: (column: string, options: unknown) => {
      orderMock(column, options);
      return Promise.resolve(result);
    },
  };
  return builder;
}

const fromMock = vi.fn(() => makeRoomAvailabilityBuilder({ data: rooms, error: null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const { getRoomAvailabilityForAccommodation } =
  await import('@/lib/services/room-assignment/room-availability-fetch-service');

beforeEach(() => {
  orderMock.mockClear();
  eqMock.mockClear();
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('getRoomAvailabilityForAccommodation', () => {
  it('TC-ROOM-09: requests rooms ordered by room_number ascending, scoped to the accommodation', async () => {
    await getRoomAvailabilityForAccommodation(ACCOMMODATION_ID);

    expect(eqMock).toHaveBeenCalledWith('accommodation_id', ACCOMMODATION_ID);
    expect(orderMock).toHaveBeenCalledWith('room_number', { ascending: true });
  });

  it('TC-ROOM-09: returns rooms with nested assignment pilgrim data intact', async () => {
    const result = await getRoomAvailabilityForAccommodation(ACCOMMODATION_ID);
    const roomWithAssignment = result[0] as unknown as (typeof rooms)[0];
    const [assignment] = roomWithAssignment.assignments;

    expect(result).toHaveLength(2);
    expect(assignment).toBeDefined();
    expect(assignment.pilgrim).toHaveProperty('first_name', 'Ahmed');
  });

  it('throws a generic error when the query fails', async () => {
    fromMock.mockReturnValueOnce(
      makeRoomAvailabilityBuilder({ data: null, error: { message: 'timeout' } }),
    );

    await expect(getRoomAvailabilityForAccommodation(ACCOMMODATION_ID)).rejects.toThrow(
      'Database error: timeout',
    );
  });
});
