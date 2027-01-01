import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkUnpricedRooms } from '@/lib/services/cron/unpriced-rooms-checker';

const raiseOrgAlert = vi.fn();

vi.mock('@/lib/services/alerts/raise-org-alert', () => ({
  raiseOrgAlert: (...args: unknown[]) => raiseOrgAlert(...args),
  checkerOutcomeFor: () => 'created',
}));

const trip = {
  id: 'trip',
  trip_name: 'Umrah',
  organization_id: 'org',
  status: 'planned',
  type: 'umrah',
};
const room = (id: string, upgradeOf: string | null) => ({
  id,
  room_type: `${id}-persoons`,
  count: 1,
  price_per_person: null,
  trip_accommodations: { id, trip_id: trip.id, upgrade_of_id: upgradeOf, trips: trip },
});
let rooms: unknown[] = [];

vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    gt: () => chain,
    eq: () => chain,
    or: () => Promise.resolve({ data: rooms, error: null }),
    in: () => chain,
    order: () => chain,
    range: () => Promise.resolve({ data: [], error: null }),
    then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
  });
  return { getSupabaseAdmin: () => ({ from: () => chain }) };
});

describe('Kamertype mist prijs and upgrade hotels (card #801)', () => {
  beforeEach(() => raiseOrgAlert.mockReset());

  it('raises no alert for a room of an upgrade hotel', async () => {
    rooms = [room('4', 'voco')];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
  });

  it('still raises it for a room of a standard hotel', async () => {
    rooms = [room('2', null), room('4', 'voco')];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).toHaveBeenCalledTimes(1);
  });
});

// Card #766: a Hajj trip has no prices by design.
describe('Kamertype mist prijs and Hajj trips', () => {
  beforeEach(() => raiseOrgAlert.mockReset());

  it('raises no alert for a room of a Hajj trip', async () => {
    const hajjRoom = room('2', null);
    hajjRoom.trip_accommodations.trips = { ...trip, type: 'hajj' };
    rooms = [hajjRoom];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
  });
});
