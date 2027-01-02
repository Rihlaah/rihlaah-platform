import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Card #853: the mode of a trip may change only while no hotel of the trip has rooms. */

type Answer = { data?: unknown; error: { message: string; code?: string } | null };

const db = vi.hoisted(() => ({
  rooms: { data: [], error: null } as Answer,
  trip: { data: null, error: null } as Answer,
  update: { error: null } as Answer,
  updated: vi.fn(),
  filteredBy: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: (column: string, value: string) => {
          db.filteredBy(table, column, value);
          return { limit: async () => db.rooms, maybeSingle: async () => db.trip };
        },
      }),
      update: (patch: unknown) => ({
        eq: async (column: string, value: string) => {
          db.updated(table, patch, column, value);
          return db.update;
        },
      }),
    }),
  }),
}));

const { changeRoomCountMode, tripHasRooms } =
  await import('@/lib/services/trip/trip-room-count-mode-service');
const { fetchRoomCountMode } =
  await import('@/lib/services/room-assignment/room-count-mode-fetch-service');

beforeEach(() => {
  vi.clearAllMocks();
  db.rooms = { data: [], error: null };
  db.trip = { data: null, error: null };
  db.update = { error: null };
});

describe('changeRoomCountMode', () => {
  it('stores the mode while the trip has no rooms', async () => {
    expect(await changeRoomCountMode('trip-a', 'fixed')).toBe(true);

    expect(db.filteredBy).toHaveBeenCalledWith(
      'room_availability',
      'trip_accommodations.trip_id',
      'trip-a',
    );
    expect(db.updated).toHaveBeenCalledWith('trips', { room_count_mode: 'fixed' }, 'id', 'trip-a');
  });

  it('writes nothing once a hotel has a room', async () => {
    db.rooms = { data: [{ id: 'room-1' }], error: null };

    expect(await changeRoomCountMode('trip-a', 'fixed')).toBe(false);
    expect(db.updated).not.toHaveBeenCalled();
  });

  it('writes nothing when the rooms cannot be read', async () => {
    db.rooms = { data: null, error: { message: 'timeout' } };

    await expect(changeRoomCountMode('trip-a', 'fixed')).rejects.toThrow('timeout');
    expect(db.updated).not.toHaveBeenCalled();
  });

  it('reports a failed write', async () => {
    db.update = { error: { message: 'no such column' } };

    await expect(changeRoomCountMode('trip-a', 'fixed')).rejects.toThrow('no such column');
  });
});

describe('tripHasRooms', () => {
  it('reads no answer as no rooms', async () => {
    db.rooms = { data: null, error: null };

    expect(await tripHasRooms('trip-a')).toBe(false);
  });
});

describe('fetchRoomCountMode', () => {
  it.each(['from_bookings', 'fixed'])('reads %s', async (mode) => {
    db.trip = { data: { room_count_mode: mode }, error: null };

    expect(await fetchRoomCountMode('trip-a')).toBe(mode);
  });

  it.each(['42703', 'PGRST204'])('is fixed without the column (%s)', async (code) => {
    db.trip = { data: null, error: { message: 'missing', code } };

    expect(await fetchRoomCountMode('trip-a')).toBe('fixed');
  });

  it('is fixed for an unknown value and for no trip', async () => {
    expect(await fetchRoomCountMode('trip-a')).toBe('fixed');
    db.trip = { data: { room_count_mode: 'later' }, error: null };
    expect(await fetchRoomCountMode('trip-a')).toBe('fixed');
  });

  it('does not guess when the trip cannot be read', async () => {
    db.trip = { data: null, error: { message: 'timeout', code: '57014' } };

    await expect(fetchRoomCountMode('trip-a')).rejects.toThrow('timeout');
  });
});
