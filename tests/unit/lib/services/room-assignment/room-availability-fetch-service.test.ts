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
const selectMock = vi.fn();

function makeRoomAvailabilityBuilder(result: QueryResult) {
  const builder = {
    select: (columns: string) => {
      selectMock(columns);
      return builder;
    },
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
  selectMock.mockClear();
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

  // Card #680: guides placed in a room travel with the room, through the
  // table's own foreign keys (never guides!room_guide_assignments: PGRST201).
  it('embeds the guides placed in each room through room_guide_assignments', async () => {
    await getRoomAvailabilityForAccommodation(ACCOMMODATION_ID);

    const columns = selectMock.mock.calls[0][0] as string;
    expect(columns).toContain(
      'guide_assignments:room_guide_assignments(id, guide_id, assigned_at, guide:guides(id, first_name, last_name, gender))',
    );
    expect(columns).not.toContain('guides!');
  });

  it('keeps the pilgrim assignments embed next to the guide embed', async () => {
    await getRoomAvailabilityForAccommodation(ACCOMMODATION_ID);

    expect(selectMock.mock.calls[0][0]).toContain('assignments:room_assignments(');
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
