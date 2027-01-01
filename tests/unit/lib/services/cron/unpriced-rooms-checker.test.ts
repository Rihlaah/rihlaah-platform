import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkUnpricedRooms } from '@/lib/services/cron/unpriced-rooms-checker';

const raiseOrgAlert = vi.fn();

vi.mock('@/lib/services/alerts/raise-org-alert', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  raiseOrgAlert: (...args: unknown[]) => raiseOrgAlert(...args),
}));

const db = vi.hoisted(() => ({
  unpriced: [] as unknown[],
  priced: [] as { trip_accommodations: { trip_id: string } }[],
  openAlerts: [] as { message: string }[],
  pricedError: null as { message: string } | null,
}));

vi.mock('@/lib/supabase/admin', () => {
  const answer = (data: unknown, error: unknown = null) => Promise.resolve({ data, error });
  const roomQuery = () => {
    let tripIds: string[] = [];
    const chain = {
      select: () => chain,
      gt: () => chain,
      order: () => chain,
      // The unpriced rooms read ends here.
      or: () => answer(db.unpriced),
      in: (_column: string, ids: string[]) => {
        tripIds = ids;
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

const unpricedRoom = (roomType: string) => ({
  room_type: roomType,
  price_per_person: null,
  trip_accommodations: { trip_id: trip.id, upgrade_of_id: null, trips: trip },
});

const pricedRoom = (roomType: string) => ({
  room_type: roomType,
  price_per_person: 500,
  trip_accommodations: { trip_id: trip.id, upgrade_of_id: null },
});

beforeEach(() => {
  raiseOrgAlert.mockReset().mockResolvedValue('created');
  Object.assign(db, { unpriced: [], priced: [], openAlerts: [], pricedError: null });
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

  it('raises nothing and fails when the priced rooms cannot be read', async () => {
    db.unpriced = [unpricedRoom('2-persoons')];
    db.pricedError = { message: 'boom' };

    const result = await checkUnpricedRooms();

    expect(raiseOrgAlert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: false, notificationsCreated: 0 });
  });
});
