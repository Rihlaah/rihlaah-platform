import { beforeEach, describe, expect, it, vi } from 'vitest';

const assertAccommodationOwnership = vi.fn();
const fetchUpgradeStay = vi.fn();
const fetchKeptPilgrims = vi.fn();
const fetchTripHotels = vi.fn();
const fetchBookingsWithUnassignedHotelUpgrades = vi.fn();
const fetchMainBookerLastNames = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  assertAccommodationOwnership: (...args: unknown[]) => assertAccommodationOwnership(...args),
}));
vi.mock('@/lib/services/room-assignment/upgrade-stay-fetch-service', () => ({
  fetchUpgradeStay: (...args: unknown[]) => fetchUpgradeStay(...args),
}));
vi.mock('@/lib/services/room-assignment/room-assignment-service', () => ({
  fetchKeptPilgrims: (...args: unknown[]) => fetchKeptPilgrims(...args),
}));
vi.mock('@/lib/repositories/hotel-stay-repository', () => ({
  fetchTripHotels: (...args: unknown[]) => fetchTripHotels(...args),
}));
vi.mock('@/lib/repositories/hotel-upgrade-report-repository', () => ({
  fetchBookingsWithUnassignedHotelUpgrades: (...args: unknown[]) =>
    fetchBookingsWithUnassignedHotelUpgrades(...args),
  fetchMainBookerLastNames: (...args: unknown[]) => fetchMainBookerLastNames(...args),
}));

const { getKeptPilgrimsAction, getUnassignedUpgradesAction, getUpgradeStayAction } =
  await import('@/lib/actions/upgrade-stay');

const HOTELS = [
  { id: 'voco', upgradeOfId: null },
  { id: 'addr', upgradeOfId: 'voco' },
  { id: 'med', upgradeOfId: null },
  { id: 'med-up', upgradeOfId: 'med' },
];

function row(bookingId: string, accommodationId: string) {
  return { bookingId, bookingNumber: `BK-${bookingId}`, accommodationId, unassignedCount: 1 };
}

beforeEach(() => {
  vi.clearAllMocks();
  assertAccommodationOwnership.mockResolvedValue({ actorId: 'user-1' });
  fetchTripHotels.mockResolvedValue(HOTELS);
  fetchBookingsWithUnassignedHotelUpgrades.mockResolvedValue([
    row('b1', 'addr'),
    row('b2', 'med-up'),
  ]);
  fetchMainBookerLastNames.mockResolvedValue(new Map([['b1', 'Ouali']]));
});

describe('upgrade stay actions', () => {
  it.each([
    ['the stay', () => getUpgradeStayAction('voco', 'trip-1'), fetchUpgradeStay],
    ['the kept pilgrims', () => getKeptPilgrimsAction('voco', 'trip-1'), fetchKeptPilgrims],
    [
      'the unassigned upgrades',
      () => getUnassignedUpgradesAction('voco', 'trip-1'),
      fetchBookingsWithUnassignedHotelUpgrades,
    ],
  ])('reads %s only after the access check', async (_name, read, source) => {
    assertAccommodationOwnership.mockRejectedValue(new Error('Forbidden'));

    await expect(read()).rejects.toThrow('Forbidden');

    expect(assertAccommodationOwnership).toHaveBeenCalledWith('voco', 'trip-1');
    expect(source).not.toHaveBeenCalled();
  });

  it('names the bookings with an unassigned upgrade of this stay only', async () => {
    const result = await getUnassignedUpgradesAction('voco', 'trip-1');

    expect(result).toEqual([{ ...row('b1', 'addr'), familyName: 'Ouali' }]);
    expect(fetchMainBookerLastNames).toHaveBeenCalledWith(['b1']);
  });
});
