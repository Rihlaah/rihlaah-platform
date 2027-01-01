import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Card #867: reading the linked bookings of a trip and numbering their groups. */

const eqMock = vi.fn();
const selectMock = vi.fn((_columns: string) => ({ eq: eqMock }));
const fromMock = vi.fn((_table: string) => ({ select: selectMock }));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: fromMock }) }));

const { fetchLinkedBookings } =
  await import('@/lib/services/room-assignment/booking-links-fetch-service');
const { linkBadgesByPilgrim } = await import('@/lib/services/room-assignment/booking-links');

function row(bookingNumber: string, groupId: string, pilgrimIds: (string | null)[]) {
  return {
    booking_id: `id-${bookingNumber}`,
    group_id: groupId,
    bookings: {
      booking_number: bookingNumber,
      booking_pilgrims: pilgrimIds.map((pilgrim_id) => ({ pilgrim_id })),
    },
  };
}

function linked(bookingNumber: string, groupId: string, pilgrimIds: string[]) {
  return { bookingNumber, groupId, pilgrimIds };
}

beforeEach(() => {
  eqMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('fetchLinkedBookings', () => {
  it('reads the links of the trip with the booking number and its persons', async () => {
    eqMock.mockResolvedValue({ data: [row('B-1', 'g', ['p1', null, 'p2'])], error: null });

    const bookings = await fetchLinkedBookings('trip-1');

    expect(fromMock).toHaveBeenCalledWith('booking_room_links');
    expect(selectMock.mock.calls[0][0]).toContain('booking_number');
    expect(eqMock).toHaveBeenCalledWith('trip_id', 'trip-1');
    expect(bookings).toEqual([linked('B-1', 'g', ['p1', 'p2'])]);
  });

  it.each(['PGRST205', '42P01'])('finds no links while the table is missing (%s)', async (code) => {
    eqMock.mockResolvedValue({ data: null, error: { code, message: 'no table' } });

    await expect(fetchLinkedBookings('trip-1')).resolves.toEqual([]);
  });

  it('fails on any other error without repeating the database text', async () => {
    eqMock.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });

    await expect(fetchLinkedBookings('trip-1')).rejects.toThrow(
      new Error('Fetch Booking Links Error'),
    );
  });
});

describe('linkBadgesByPilgrim', () => {
  it('numbers the groups by their lowest booking number', () => {
    const badges = linkBadgesByPilgrim([
      linked('B-1031', 'late', ['c']),
      linked('B-1000', 'early', ['a']),
      linked('B-1024', 'late', ['b']),
      linked('B-999', 'early', ['d']),
    ]);

    expect(badges.d).toEqual({ groupNumber: 1, bookingNumbers: ['B-999', 'B-1000'] });
    expect(badges.a).toEqual(badges.d);
    expect(badges.c).toEqual({ groupNumber: 2, bookingNumbers: ['B-1024', 'B-1031'] });
    expect(badges.b).toEqual(badges.c);
  });

  it('keeps the first group of a person who is in two linked bookings', () => {
    const badges = linkBadgesByPilgrim([
      linked('B-3', 'second', ['a']),
      linked('B-4', 'second', []),
      linked('B-1', 'first', ['a']),
      linked('B-2', 'first', []),
    ]);

    expect(badges.a.groupNumber).toBe(1);
  });

  it('has no badges without links', () => {
    expect(linkBadgesByPilgrim([])).toEqual({});
  });
});
