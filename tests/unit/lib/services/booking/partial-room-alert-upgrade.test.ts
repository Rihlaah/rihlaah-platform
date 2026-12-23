import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  raisePartialRoomAlertsIfNeeded,
  resolvePartialRoomAlertsIfFilled,
  syncPartialRoomAlertsAfterAmendment,
} from '@/lib/services/booking/partial-room-alert-service';

// Card #804: a trip with an upgrade hotel checks and names every hotel.

const TRIPLE = '3-persoons';
const THREE = 3;
const titleIn = (hotel: string) => `Niet volledig gevulde 3-persoonskamer in ${hotel}`;

const raise = vi.fn();
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({
  raiseOrgAlert: (_client: unknown, alert: unknown) => raise(alert),
}));

let tables: Record<string, { data: unknown; error: null }>;
const updates: Array<{ values: Record<string, unknown>; ids: unknown }> = [];

function queryBuilder(table: string) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'like']) {
    builder[method] = () => builder;
  }
  builder.single = async () => tables[table];
  builder.update = (values: Record<string, unknown>) => ({
    in: async (_column: string, ids: unknown) => {
      updates.push({ values, ids });
      return { error: null };
    },
    eq: async (_column: string, ids: unknown) => {
      updates.push({ values, ids });
      return { error: null };
    },
  });
  builder.then = (resolve: (value: unknown) => unknown) => resolve(tables[table]);
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => queryBuilder(table) }),
}));

const ok = (data: unknown) => ({ data, error: null });
const hotel = (id: string, name: string, city: string, upgradeOf: string | null = null) => ({
  id,
  hotel_name: name,
  city,
  upgrade_of_id: upgradeOf,
});

/** A booking of 3 with `booked` upgrades, of which the persons in `holders` got one. */
function setup({ booked = 1, holders = ['p1'], status = 'confirmed' } = {}) {
  tables = {
    bookings: ok({
      id: 'booking-1',
      booking_number: 'BK-1',
      booking_status: status,
      organization_id: 'org-1',
      trip_id: 'trip-1',
      trip: { start_date: '2027-02-20' },
      extras_selection: booked
        ? [
            {
              extra_code: 'UP',
              category: 'hotel_upgrade',
              trip_accommodation_id: 'address',
              quantity: booked,
            },
          ]
        : [],
      booking_pilgrims: ['Yusuf', 'Fatima', 'Adam'].map((name, index) => ({
        id: `p${index + 1}`,
        type: index === 0 ? 'main' : 'additional',
        first_name: name,
        last_name: 'A',
        preferred_roomtype: TRIPLE,
      })),
    }),
    trip_accommodations: ok([
      hotel('medina', 'Pullman', 'Medina'),
      hotel('voco', 'VOCO', 'Mekka'),
      hotel('address', 'The Address', 'Mekka', 'voco'),
    ]),
    room_type_counts: ok(
      ['medina', 'voco', 'address'].map((id) => ({
        accommodation_id: id,
        room_type: TRIPLE,
        places: THREE,
      })),
    ),
    booking_pilgrim_extras: ok(
      holders.map((id) => ({ booking_pilgrim_id: id, extra_code: 'UP', quantity: 1 })),
    ),
    org_alerts: ok([]),
  };
}

const raisedTitles = () => raise.mock.calls.map(([alert]) => (alert as { title: string }).title);
const openAlerts = (...titles: string[]) => {
  tables.org_alerts = ok(titles.map((title, index) => ({ id: `a${index}`, title, message: '' })));
};
const closedIds = () => updates.filter((entry) => entry.values.is_resolved).map((e) => e.ids);

beforeEach(() => {
  raise.mockReset().mockResolvedValue('created');
  updates.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('partial-room alerts on a trip with an upgrade hotel', () => {
  it('raises one alert per hotel, named, and none for Medina', async () => {
    setup();

    await raisePartialRoomAlertsIfNeeded('booking-1');

    expect(raisedTitles()).toEqual([titleIn('VOCO'), titleIn('The Address')]);
  });

  it('waits until every upgrade is assigned', async () => {
    setup({ booked: 2 });

    await raisePartialRoomAlertsIfNeeded('booking-1');

    expect(raise).not.toHaveBeenCalled();
  });

  it('closes the alerts that a new assignment fills, keeping the others', async () => {
    setup({ booked: 3, holders: ['p1', 'p2', 'p3'] });
    openAlerts(titleIn('VOCO'), titleIn('The Address'));

    await raisePartialRoomAlertsIfNeeded('booking-1');

    expect(closedIds()).toEqual([['a0', 'a1']]);
  });

  it('refreshes the message of an alert that stays open instead of adding one', async () => {
    setup();
    raise.mockResolvedValue('skipped');
    openAlerts(titleIn('VOCO'), titleIn('The Address'));

    await raisePartialRoomAlertsIfNeeded('booking-1');

    expect(closedIds()).toEqual([]);
    expect(updates.map((entry) => entry.ids)).toEqual(['a0', 'a1']);
  });

  it('keeps a named alert open while its hotel has a gap', async () => {
    setup();
    openAlerts(titleIn('VOCO'), titleIn('Pullman'));

    await resolvePartialRoomAlertsIfFilled('booking-1');

    expect(closedIds()).toEqual([['a1']]);
    expect(raise).not.toHaveBeenCalled();
  });

  it('raises the new hotel after an amendment of a booking with an upgrade', async () => {
    setup();

    await syncPartialRoomAlertsAfterAmendment('booking-1');

    expect(raisedTitles()).toHaveLength(2);
  });

  it('raises nothing after an amendment without upgrade or open alert', async () => {
    setup({ booked: 0, holders: [] });

    await syncPartialRoomAlertsAfterAmendment('booking-1');

    expect(raise).not.toHaveBeenCalled();
  });

  it('leaves a cancelled booking alone', async () => {
    setup({ status: 'cancelled' });

    await raisePartialRoomAlertsIfNeeded('booking-1');

    expect(raise).not.toHaveBeenCalled();
  });
});
