import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #681, bug 9: a generated programme item takes the time zone of the
// source row it was generated from. Before, one trip's list mixed Amsterdam
// and Saudi wall times with nothing recording which.

interface FakeState {
  trip: object;
  existing: Record<string, unknown>[];
  updates: { id: string; payload: Record<string, unknown> }[];
  inserts: Record<string, unknown>[];
}

const fake = vi.hoisted(() => ({
  state: { trip: {}, existing: [], updates: [], inserts: [] } as FakeState,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      let mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let insertedRows: Record<string, unknown>[] = [];
      let updatePayload: Record<string, unknown> = {};
      const result = () => {
        if (table === 'trips') {
          return { data: fake.state.trip, error: null };
        }
        if (mode === 'insert') {
          return { data: insertedRows, error: null };
        }
        return { data: mode === 'select' ? fake.state.existing : null, error: null };
      };
      chain.select = vi.fn(() => chain);
      chain.in = vi.fn(() => chain);
      chain.insert = vi.fn((rows: Record<string, unknown>[]) => {
        mode = 'insert';
        insertedRows = rows;
        fake.state.inserts.push(...rows);
        return chain;
      });
      chain.update = vi.fn((payload: Record<string, unknown>) => {
        mode = 'update';
        updatePayload = payload;
        return chain;
      });
      chain.delete = vi.fn(() => {
        mode = 'delete';
        return chain;
      });
      chain.eq = vi.fn((column: string, value: unknown) => {
        if (mode === 'update' && column === 'id') {
          fake.state.updates.push({ id: String(value), payload: updatePayload });
        }
        return chain;
      });
      chain.single = vi.fn(() => Promise.resolve(result()));
      chain.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve, reject);
      return chain;
    },
  }),
}));

const { generateActivitiesFromTripData, generateBulkActivities } =
  await import('@/lib/services/trip/trip-schedule-service');

type TripInput = Parameters<typeof generateActivitiesFromTripData>[0];

const AMSTERDAM = 'Europe/Amsterdam';
const RIYADH = 'Asia/Riyadh';

function flight(overrides: Record<string, unknown> = {}) {
  return {
    flight_type: 'heen',
    leg_order: 1,
    flight_number: 'SV214',
    airline: 'Saudia',
    departure_time: '10:25',
    departure_date: '2026-12-05',
    departure_airport: 'AMS',
    arrival_airport: 'JED',
    departure_time_zone: AMSTERDAM,
    arrival_time_zone: RIYADH,
    ...overrides,
  };
}

function tripWithAllSources(overrides: Record<string, unknown> = {}): TripInput {
  return {
    id: 'trip-1',
    start_date: '2026-12-05',
    end_date: '2026-12-19',
    flights: [
      flight(),
      flight({
        flight_type: 'terug',
        departure_time: '23:30',
        departure_date: '2026-12-19',
        departure_airport: 'JED',
        arrival_airport: 'AMS',
        departure_time_zone: RIYADH,
        arrival_time_zone: AMSTERDAM,
      }),
    ],
    accommodations: [
      {
        city: 'Mekka',
        hotel_name: 'Hotel Safwah',
        check_in_date: '2026-12-05',
        check_out_date: '2026-12-12',
        check_in_time: '14:00',
        check_out_time: '11:00',
        time_zone: RIYADH,
      },
    ],
    transport: [
      {
        route_name: 'Bus Luchthaven-Hotel',
        transport_type: 'bus',
        transport_date: '2026-12-05',
        transport_time: '20:00',
        time_zone: RIYADH,
      },
    ],
    ...overrides,
  } as TripInput;
}

function zoneByName(activities: ReturnType<typeof generateActivitiesFromTripData>) {
  return Object.fromEntries(activities.map((item) => [item.name, item.time_zone]));
}

describe('generateActivitiesFromTripData time zones (bug 9)', () => {
  it('gives each generated activity the zone of its source', () => {
    const activities = generateActivitiesFromTripData(tripWithAllSources());

    expect(zoneByName(activities)).toEqual({
      Heenvlucht: AMSTERDAM,
      'Bus Luchthaven-Hotel': RIYADH,
      'Inchecken hotel Mekka': RIYADH,
      'Uitchecken hotel Mekka': RIYADH,
      Terugvlucht: RIYADH,
    });
  });

  it('uses the departure zone for a flight, also for a connection that leaves from another airport', () => {
    const trip = tripWithAllSources({
      flights: [
        flight({ departure_time_zone: AMSTERDAM }),
        flight({
          leg_order: 2,
          departure_time: '02:45',
          departure_date: '2026-12-06',
          departure_airport: 'IST',
          departure_time_zone: 'Europe/Istanbul',
        }),
      ],
    });

    const flights = generateActivitiesFromTripData(trip).filter(
      (item) => item.activity_type === 'Vlucht',
    );

    expect(flights.map((item) => item.time_zone)).toEqual([AMSTERDAM, 'Europe/Istanbul']);
  });

  it('sends no zone when the source has none, so the server fills its default', () => {
    const trip = tripWithAllSources({
      flights: [flight({ departure_time_zone: null })],
      accommodations: [
        {
          city: 'Mekka',
          hotel_name: 'Hotel Safwah',
          check_in_date: '2026-12-05',
          check_out_date: '2026-12-12',
          check_in_time: null,
          check_out_time: null,
        },
      ],
      transport: [],
    });

    const activities = generateActivitiesFromTripData(trip);

    expect(activities.length).toBeGreaterThan(0);
    for (const activity of activities) {
      expect(activity).not.toHaveProperty('time_zone');
    }
  });
});

function existingFlightActivity(overrides: Record<string, unknown> = {}) {
  return {
    id: 'existing-heen',
    trip_id: 'trip-1',
    date: '2026-12-05',
    time: '10:25:00',
    name: 'Heenvlucht',
    description: 'Vlucht SV214',
    remarks: null,
    is_manual: false,
    time_zone: AMSTERDAM,
    ...overrides,
  };
}

function updatedZone(id: string): unknown {
  return fake.state.updates.find((update) => update.id === id)?.payload.time_zone;
}

describe('regenerating the programme keeps flight items on their departure airport', () => {
  beforeEach(() => {
    fake.state = { trip: tripWithAllSources(), existing: [], updates: [], inserts: [] };
  });

  it('puts a flight item back on the zone of its departure airport, also when it was set by hand', async () => {
    fake.state.existing = [existingFlightActivity({ time_zone: 'Europe/London' })];

    await generateBulkActivities('trip-1', true);

    expect(updatedZone('existing-heen')).toBe(AMSTERDAM);
  });

  it('follows the source when the flight moved to another time', async () => {
    fake.state.existing = [
      existingFlightActivity({ time: '08:00:00', time_zone: 'Europe/London' }),
    ];

    await generateBulkActivities('trip-1', true);

    expect(updatedZone('existing-heen')).toBe(AMSTERDAM);
  });

  it('takes the zone of a transport from the transport row: the source is the master', async () => {
    fake.state.existing = [
      {
        id: 'existing-bus',
        trip_id: 'trip-1',
        date: '2026-12-05',
        time: '20:00:00',
        name: 'Bus Luchthaven-Hotel',
        description: 'bus',
        remarks: null,
        is_manual: false,
        time_zone: AMSTERDAM,
      },
    ];

    await generateBulkActivities('trip-1', true);

    expect(updatedZone('existing-bus')).toBe(RIYADH);
  });

  it('inserts new generated activities with their source zone', async () => {
    await generateBulkActivities('trip-1', false);

    const inserted = Object.fromEntries(fake.state.inserts.map((row) => [row.name, row.time_zone]));
    expect(inserted).toMatchObject({ Heenvlucht: AMSTERDAM, 'Inchecken hotel Mekka': RIYADH });
  });
});
