import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #805: generating the programme again updates the items of each stay; it never
// duplicates them and keeps what a begeleider changed.

interface Row extends Record<string, unknown> {
  id: string;
}

const fake = vi.hoisted(() => ({
  trip: {} as object,
  existing: [] as Record<string, unknown>[],
  updates: [] as { id: string; payload: Record<string, unknown> }[],
  inserts: [] as Record<string, unknown>[],
  deleted: [] as string[],
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      let mode = 'select';
      let payload: Record<string, unknown> = {};
      const result = () => {
        if (table === 'trips') {
          return { data: fake.trip, error: null };
        }
        return { data: mode === 'select' ? fake.existing : [], error: null };
      };
      chain.select = () => chain;
      chain.single = () => Promise.resolve(result());
      chain.insert = (rows: Record<string, unknown>[]) => {
        mode = 'insert';
        fake.inserts.push(...rows);
        return chain;
      };
      chain.update = (row: Record<string, unknown>) => {
        mode = 'update';
        payload = row;
        return chain;
      };
      chain.delete = () => {
        mode = 'delete';
        return chain;
      };
      chain.in = (_column: string, ids: string[]) => {
        if (mode === 'delete') {
          fake.deleted.push(...ids);
        }
        return chain;
      };
      chain.eq = (column: string, value: string) => {
        if (mode === 'update' && column === 'id') {
          fake.updates.push({ id: value, payload });
        }
        return chain;
      };
      chain.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve);
      return chain;
    },
  }),
}));

const { generateBulkActivities } = await import('@/lib/services/trip/trip-schedule-service');

function hotel(id: string, city: string, name: string, from: string, to: string) {
  return {
    id,
    city,
    hotel_name: name,
    check_in_date: from,
    check_out_date: to,
    check_in_time: null as string | null,
    check_out_time: null,
    upgrade_of_id: null as string | null,
  };
}

const VOCO = hotel('voco', 'Mekka', 'VOCO', '2026-12-05', '2026-12-10');
const ADDRESS = { ...VOCO, id: 'address', hotel_name: 'The Address', upgrade_of_id: 'voco' };
const SWISS = hotel('swiss', 'Mekka', 'Swissotel', '2026-12-14', '2026-12-18');

function trip(accommodations: object[]) {
  return {
    id: 'trip-1',
    start_date: '2026-12-05',
    end_date: '2026-12-18',
    flights: [],
    accommodations,
    transport: [],
  };
}

function item(id: string, name: string, date: string, time: string, extra: object = {}): Row {
  return {
    id,
    trip_id: 'trip-1',
    name,
    date,
    time,
    description: '',
    remarks: null,
    is_manual: false,
    stay_accommodation_id: null,
    ...extra,
  };
}

const CHECK_IN = 'Inchecken hotel Mekka';
const CHECK_OUT = 'Uitchecken hotel Mekka';

/** The items a trip with VOCO and Swissotel had before the link existed. */
function unlinkedItems(): Row[] {
  return [
    item('in-1', CHECK_IN, '2026-12-05', '14:00:00', { remarks: 'Lobby' }),
    item('out-1', CHECK_OUT, '2026-12-10', '13:00:00'),
    item('in-2', CHECK_IN, '2026-12-14', '18:30:00'),
    item('out-2', CHECK_OUT, '2026-12-18', '13:00:00'),
  ];
}

function updated(id: string) {
  return fake.updates.find((update) => update.id === id)?.payload;
}

function expectNoNewOrRemovedItems() {
  expect(fake.inserts).toEqual([]);
  expect(fake.deleted).toEqual([]);
}

describe('regenerating the programme (card #805)', () => {
  beforeEach(() => {
    fake.trip = trip([VOCO, ADDRESS, SWISS]);
    fake.existing = [];
    fake.updates = [];
    fake.inserts = [];
    fake.deleted = [];
  });

  it('links the items of an existing trip instead of duplicating them', async () => {
    fake.existing = unlinkedItems();

    await generateBulkActivities('trip-1', true);

    expectNoNewOrRemovedItems();
    expect(
      ['in-1', 'out-1', 'in-2', 'out-2'].map((id) => updated(id)?.stay_accommodation_id),
    ).toEqual(['voco', 'voco', 'swiss', 'swiss']);
    expect(updated('in-1')).toMatchObject({ remarks: 'Lobby' });
    expect(updated('in-2')).toMatchObject({ remarks: null });
  });

  it('keeps the time and remark of a check-in a begeleider moved', async () => {
    // The backend wrote the new moment back to the stay.
    fake.trip = trip([
      { ...VOCO, check_in_date: '2026-12-06', check_in_time: '16:30:00' },
      ADDRESS,
      SWISS,
    ]);
    const [, ...rest] = unlinkedItems();
    fake.existing = [
      item('in-1', CHECK_IN, '2026-12-06', '16:30:00', {
        remarks: 'Lobby',
        stay_accommodation_id: 'voco',
      }),
      ...rest,
    ];

    await generateBulkActivities('trip-1', true);

    expectNoNewOrRemovedItems();
    expect(updated('in-1')).toMatchObject({
      date: '2026-12-06',
      time: '16:30:00',
      remarks: 'Lobby',
    });
  });

  it('matches a linked item on its stay when the date of the hotel changed', async () => {
    fake.trip = trip([VOCO, { ...SWISS, check_in_date: '2026-12-13' }]);
    fake.existing = unlinkedItems().map((row, index) => ({
      ...row,
      stay_accommodation_id: index < 2 ? 'voco' : 'swiss',
    }));

    await generateBulkActivities('trip-1', true);

    expectNoNewOrRemovedItems();
    expect(updated('in-2')).toMatchObject({ date: '2026-12-13' });
  });

  it('does not take the linked item of another stay for a stay on the same date', async () => {
    fake.trip = trip([VOCO, hotel('new', 'Mekka', 'New', '2026-12-05', '2026-12-08')]);
    fake.existing = [
      item('in-1', CHECK_IN, '2026-12-05', '14:00:00', {
        remarks: 'Lobby',
        stay_accommodation_id: 'voco',
      }),
    ];

    await generateBulkActivities('trip-1', true);

    expect(updated('in-1')).toMatchObject({ stay_accommodation_id: 'voco', remarks: 'Lobby' });
    expect(fake.inserts.map((row) => [row.name, row.stay_accommodation_id])).toContainEqual([
      CHECK_IN,
      'new',
    ]);
  });

  it('leaves manual items and items of other kinds alone', async () => {
    fake.trip = {
      ...trip([VOCO]),
      transport: [
        {
          route_name: 'Ziyarat',
          transport_type: 'bus',
          transport_date: '2026-12-07',
          transport_time: '09:00',
        },
      ],
    };
    fake.existing = [item('bus', 'Ziyarat', '2026-12-07', '09:00:00', { remarks: 'Water' })];

    await generateBulkActivities('trip-1', true);

    expect(updated('bus')).toMatchObject({ remarks: 'Water' });
    expect(updated('bus')).not.toHaveProperty('stay_accommodation_id');
    expect(fake.deleted).toEqual([]);
  });
});
