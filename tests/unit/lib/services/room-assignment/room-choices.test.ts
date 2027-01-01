import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makePilgrim } from '../../../room-assignment/fixtures/factories';

import type { RoomChoice } from '@/lib/services/room-assignment/room-choices';

/** Card #865: reading the chosen rooms of a trip and turning them into roommate groups. */

const DOUBLE = '2-persoons';
const eqMock = vi.fn();
const selectMock = vi.fn((_columns: string) => ({ eq: eqMock }));
const fromMock = vi.fn((_table: string) => ({ select: selectMock }));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: fromMock }) }));

const { applyRoomChoices, fetchRoomChoices } =
  await import('@/lib/services/room-assignment/room-choices');

function row(overrides: Record<string, unknown> = {}) {
  return {
    pilgrim_id: 'p1',
    preferred_roomtype: DOUBLE,
    preferred_room_number: 1,
    type: 'main',
    bookings: { trip_id: 'trip-1', booking_number: 'B1' },
    ...overrides,
  };
}

function choice(overrides: Partial<RoomChoice> = {}): RoomChoice {
  return {
    pilgrimId: 'p1',
    bookingNumber: 'B1',
    roomType: DOUBLE,
    roomNumber: 1,
    isMainBooker: false,
    ...overrides,
  };
}

beforeEach(() => {
  eqMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('fetchRoomChoices', () => {
  it('reads the choices of the trip and skips rows without a pilgrim', async () => {
    eqMock.mockResolvedValue({
      data: [row(), row({ pilgrim_id: null }), row({ pilgrim_id: 'p2', type: 'additional' })],
      error: null,
    });

    const choices = await fetchRoomChoices('trip-1');

    expect(fromMock).toHaveBeenCalledWith('booking_pilgrims');
    expect(selectMock.mock.calls[0][0]).toContain('preferred_room_number');
    expect(eqMock).toHaveBeenCalledWith('bookings.trip_id', 'trip-1');
    expect(choices).toEqual([
      choice({ isMainBooker: true }),
      choice({ pilgrimId: 'p2', isMainBooker: false }),
    ]);
  });

  it.each(['42703', 'PGRST204'])(
    'goes on without choices when the column is missing (%s)',
    async (code) => {
      eqMock.mockResolvedValue({ data: null, error: { code, message: 'no column' } });

      await expect(fetchRoomChoices('trip-1')).resolves.toEqual([]);
      expect(console.error).toHaveBeenCalled();
    },
  );

  it('fails on any other error', async () => {
    eqMock.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });

    await expect(fetchRoomChoices('trip-1')).rejects.toThrow('Fetch Room Choices Error');
  });
});

describe('applyRoomChoices', () => {
  const pilgrim = (id: string, overrides = {}) =>
    makePilgrim({ id, booking_number: 'B1', room_type_booked: DOUBLE, ...overrides });

  function groupsOf(pilgrims: ReturnType<typeof pilgrim>[], choices: RoomChoice[]) {
    return applyRoomChoices(pilgrims, choices).map((entry) => entry.roommate_group);
  }

  it('gives persons with the same choice the same group, and other rooms another one', () => {
    const [first, second, third] = groupsOf(
      [pilgrim('p1'), pilgrim('p2'), pilgrim('p3')],
      [choice(), choice({ pilgrimId: 'p2' }), choice({ pilgrimId: 'p3', roomNumber: 2 })],
    );

    expect(first).toBe(`B1\u0000${DOUBLE}\u00001`);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it('keeps the same room of two bookings apart', () => {
    const [first, second] = groupsOf(
      [pilgrim('p1'), pilgrim('p2', { booking_number: 'B2' })],
      [choice(), choice({ pilgrimId: 'p2', bookingNumber: 'B2' })],
    );

    expect(second).not.toBe(first);
  });

  it.each([
    ['without a number', {}, { roomNumber: null }],
    ['of another type than booked', { room_type_booked: '4-persoons' }, {}],
    ['of a person without a bed', { room_type_booked: '' }, { roomType: null }],
    ['of another booking', { booking_number: 'B9' }, {}],
  ])('ignores a choice %s', (_label, pilgrimOverrides, choiceOverrides) => {
    expect(groupsOf([pilgrim('p1', pilgrimOverrides)], [choice(choiceOverrides)])).toEqual([null]);
  });

  it('marks the main booker, also without a room choice', () => {
    const [main, other] = applyRoomChoices(
      [pilgrim('p1'), pilgrim('p2')],
      [choice({ roomNumber: null, isMainBooker: true }), choice({ pilgrimId: 'p2' })],
    );

    expect([main.is_main_booker, other.is_main_booker]).toEqual([true, false]);
  });
});
