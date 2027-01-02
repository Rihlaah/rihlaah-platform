import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkUnpricedRooms } from '@/lib/services/cron/unpriced-rooms-checker';

const raiseOrgAlert = vi.fn();

vi.mock('@/lib/services/alerts/raise-org-alert', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  raiseOrgAlert: (...args: unknown[]) => raiseOrgAlert(...args),
}));

const db = vi.hoisted(() => ({
  unpriced: [] as unknown[],
  unpricedWithoutRooms: [] as unknown[],
  withoutRoomsError: null as { code?: string; message: string } | null,
  priced: [] as { trip_accommodations: { trip_id: string } }[],
  openAlerts: [] as { message: string }[],
  pricedError: null as { message: string } | null,
  pricedTripIdReads: [] as string[][],
}));

vi.mock('@/lib/supabase/admin', () => {
  const answer = (data: unknown, error: unknown = null) => Promise.resolve({ data, error });
  const roomQuery = () => {
    let tripIds: string[] = [];
    let fromBookings = false;
    const chain = {
      select: () => chain,
      gt: () => chain,
      order: () => chain,
      eq: (column: string) => {
        fromBookings ||= column === 'trip_accommodations.trips.room_count_mode';
        return chain;
      },
      // The unpriced rooms reads end here.
      or: () =>
        fromBookings ? answer(db.unpricedWithoutRooms, db.withoutRoomsError) : answer(db.unpriced),
      in: (_column: string, ids: string[]) => {
        tripIds = ids;
        db.pricedTripIdReads.push(ids);
        return chain;
      },
      // The priced rooms read ends here.
      range: (from: number, to: number) => {
        const rows = db.priced.filter((row) => tripIds.includes(row.trip_accommodations.trip_id));
        return answer(db.pricedError ? null : rows.slice(from, to + 1), db.pricedError);
      },
    };
    return chain;
  };
  const alertQuery = () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      then: (resolve: (value: unknown) => unknown) => resolve({ data: db.openAlerts, error: null }),
    };
    return chain;
  };
  return {
    getSupabaseAdmin: () => ({
      from: (table: string) => (table === 'org_alerts' ? alertQuery() : roomQuery()),
    }),
  };
});

const trip = {
  id: 'trip',
  trip_name: 'Umrah',
  organization_id: 'org',
  status: 'planned',
  type: 'umrah',
};

const TRIPS_PER_READ = 100;
const TRIPS_IN_LAST_READ = 50;

const unpricedRoom = (roomType: string, tripId = trip.id) => ({
  room_type: roomType,
  count: 1,
  price_per_person: null,
  trip_accommodations: { trip_id: tripId, upgrade_of_id: null, trips: { ...trip, id: tripId } },
});

const pricedRoom = (roomType: string, tripId = trip.id) => ({
  room_type: roomType,
  price_per_person: 500,
  trip_accommodations: { trip_id: tripId, upgrade_of_id: null },
});

beforeEach(() => {
  raiseOrgAlert.mockReset().mockResolvedValue('created');
  Object.assign(db, {
    unpriced: [],
    unpricedWithoutRooms: [],
    withoutRoomsError: null,
    priced: [],
    openAlerts: [],
    pricedError: null,
  });
  db.pricedTripIdReads = [];
});

describe('checkUnpricedRooms across the hotels of a trip (card #871)', () => {
  it('raises nothing when another standard hotel has a price', async () => {
    db.unpriced = [unpricedRoom('2-persoons')];
    db.priced = [pricedRoom('2-persoons')];

    const result = await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: true, notificationsCreated: 0, checked: 1 });
  });

  it('raises one unchanged alert when two hotels miss the price', async () => {
    db.unpriced = [unpricedRoom('2-persoons'), unpricedRoom('2-persoons')];

    const result = await checkUnpricedRooms();

    expect(raiseOrgAlert).toHaveBeenCalledTimes(1);
    expect(raiseOrgAlert.mock.calls[0][1]).toEqual({
      organizationId: 'org',
      tripId: 'trip',
      category: 'financial',
      urgency: 'medium',
      title: 'Kamertype mist prijs',
      message:
        "Let op: Kamertype '2-persoons' bij reis 'Umrah' heeft voorraad maar geen prijs. Kamertype wordt nu niet getoond op boekingpagina.",
      actionLink: '/dashboard/organisator/reizen/trip',
    });
    expect(result).toMatchObject({ success: true, notificationsCreated: 1 });
  });

  it('skips a room type whose alert is still open', async () => {
    db.unpriced = [unpricedRoom('2-persoons'), unpricedRoom('2-persoons')];
    db.openAlerts = [{ message: "Let op: Kamertype '2-persoons' bij reis 'Umrah'" }];

    const result = await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ notificationsCreated: 0, notificationsSkipped: 1 });
  });

  it('finds a price beyond the first response of the priced rooms', async () => {
    db.unpriced = [unpricedRoom('2-persoons')];
    db.priced = [
      ...Array.from({ length: 1000 }, () => pricedRoom('4-persoons')),
      pricedRoom('2-persoons'),
    ];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
  });

  it('reads the priced rooms of more than 100 trips in chunks', async () => {
    const tripIds = Array.from(
      { length: 2 * TRIPS_PER_READ + TRIPS_IN_LAST_READ },
      (_, index) => `trip-${index}`,
    );
    db.unpriced = tripIds.map((tripId) => unpricedRoom('2-persoons', tripId));
    db.priced = [pricedRoom('2-persoons', 'trip-150'), pricedRoom('2-persoons', 'trip-249')];

    const result = await checkUnpricedRooms();

    const chunkSizes = db.pricedTripIdReads.map((ids) => ids.length);
    expect(chunkSizes).toEqual([TRIPS_PER_READ, TRIPS_PER_READ, TRIPS_IN_LAST_READ]);
    expect(db.pricedTripIdReads.flat()).toEqual(tripIds);
    const alertedTripIds = raiseOrgAlert.mock.calls.map(([, alert]) => alert.tripId);
    expect(alertedTripIds).toEqual(
      tripIds.filter((tripId) => tripId !== 'trip-150' && tripId !== 'trip-249'),
    );
    expect(result).toMatchObject({ success: true, notificationsCreated: 248 });
  });

  it('raises nothing and fails when the priced rooms cannot be read', async () => {
    db.unpriced = [unpricedRoom('2-persoons')];
    db.pricedError = { message: 'boom' };

    const result = await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: false, notificationsCreated: 0 });
  });
});

describe('checkUnpricedRooms while the bookings decide the rooms (card #853)', () => {
  const withoutRooms = { ...unpricedRoom('2-persoons'), count: 0 };

  it('also warns about a room type that has no rooms yet', async () => {
    db.unpricedWithoutRooms = [withoutRooms];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).toHaveBeenCalledTimes(1);
    expect(raiseOrgAlert.mock.calls[0][1].message).toBe(
      "Let op: Kamertype '2-persoons' bij reis 'Umrah' heeft geen prijs. Kamertype wordt nu niet getoond op boekingpagina.",
    );
  });

  it('raises nothing once another standard hotel has the price', async () => {
    db.unpricedWithoutRooms = [withoutRooms];
    db.priced = [pricedRoom('2-persoons')];

    await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
  });

  it('keeps checking the other trips while the column does not exist yet', async () => {
    db.unpriced = [unpricedRoom('2-persoons')];
    db.withoutRoomsError = { code: '42703', message: 'column does not exist' };

    expect(await checkUnpricedRooms()).toMatchObject({ success: true, notificationsCreated: 1 });
  });

  it('fails when the room types cannot be read', async () => {
    db.withoutRoomsError = { code: '57014', message: 'timeout' };

    expect(await checkUnpricedRooms()).toMatchObject({ success: false });
  });
});
