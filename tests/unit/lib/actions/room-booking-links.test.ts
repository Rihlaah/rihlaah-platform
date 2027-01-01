import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Card #867: who may read the linked bookings of a trip. */

const mocks = vi.hoisted(() => ({ assertTripOwnership: vi.fn(), fetchLinkedBookings: vi.fn() }));

vi.mock('@/lib/services/trip/trip-auth-guard', async () => ({
  assertTripOwnership: mocks.assertTripOwnership,
  TripNotFoundOrForbidden: class TripNotFoundOrForbidden extends Error {},
}));
vi.mock('@/lib/services/room-assignment/booking-links-fetch-service', () => ({
  fetchLinkedBookings: mocks.fetchLinkedBookings,
}));

const { getRoomBookingLinksAction } = await import('@/lib/actions/room-booking-links');
const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');

beforeEach(() => {
  mocks.assertTripOwnership.mockReset().mockResolvedValue({});
  mocks.fetchLinkedBookings
    .mockReset()
    .mockResolvedValue([{ bookingNumber: 'B-1', groupId: 'g', pilgrimIds: ['p1'] }]);
});

describe('getRoomBookingLinksAction', () => {
  it('gives an organizer of the trip the badge of every linked pilgrim', async () => {
    const badges = await getRoomBookingLinksAction('trip-1');

    expect(mocks.assertTripOwnership).toHaveBeenCalledWith('trip-1');
    expect(badges).toEqual({ p1: { groupNumber: 1, bookingNumbers: ['B-1'] } });
  });

  it('reads nothing for somebody else', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

    await expect(getRoomBookingLinksAction('trip-1')).resolves.toEqual({});
    expect(mocks.fetchLinkedBookings).not.toHaveBeenCalled();
  });

  it('does not hide another failure of the access check', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new Error('down'));

    await expect(getRoomBookingLinksAction('trip-1')).rejects.toThrow('down');
  });
});
