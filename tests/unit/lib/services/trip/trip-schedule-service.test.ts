import { describe, expect, it } from 'vitest';

import { generateActivitiesFromTripData } from '@/lib/services/trip/trip-schedule-service';

// ── Fixture builders ─────────────────────────────────────────────────────────
// generateActivitiesFromTripData is a pure function (no Supabase, no network),
// so fixtures are plain object literals shaped like the module's private
// TripWithDetails / FlightSegment / AccommodationRecord / TransportRecord
// interfaces.

function buildFlight(
  overrides: Partial<{
    flight_type: 'heen' | 'terug';
    leg_order: number | null;
    flight_number: string | null;
    airline: string | null;
    departure_time: string;
    departure_airport: string | null;
    arrival_airport: string | null;
  }> = {},
) {
  return {
    flight_type: 'heen' as const,
    leg_order: 1,
    flight_number: 'RH100',
    airline: 'Rihlaah Air',
    departure_time: '06:00',
    departure_airport: 'AMS',
    arrival_airport: 'JED',
    ...overrides,
  };
}

function buildAccommodation(
  overrides: Partial<{
    city: string;
    hotel_name: string;
    check_in_date: string;
    check_out_date: string;
    check_in_time: string | null;
    check_out_time: string | null;
  }> = {},
) {
  return {
    city: 'Mekka',
    hotel_name: 'Hotel Al Safwah',
    check_in_date: '2026-08-05',
    check_out_date: '2026-08-10',
    check_in_time: null,
    check_out_time: null,
    ...overrides,
  };
}

function buildTransport(
  overrides: Partial<{
    route_name: string | null;
    transport_type: string;
    transport_date: string;
    transport_time: string;
  }> = {},
) {
  return {
    route_name: 'Bus transfer',
    transport_type: 'bus',
    transport_date: '2026-08-05',
    transport_time: '10:00',
    ...overrides,
  };
}

function buildTrip(
  overrides: Partial<{
    id: string;
    start_date: string;
    end_date: string;
    flights: ReturnType<typeof buildFlight>[];
    accommodations: ReturnType<typeof buildAccommodation>[];
    transport: ReturnType<typeof buildTransport>[];
  }> = {},
) {
  return {
    id: 'trip-1',
    start_date: '2026-08-04',
    end_date: '2026-08-10',
    flights: [],
    accommodations: [],
    transport: [],
    ...overrides,
  };
}

function findActivity(activities: ReturnType<typeof generateActivitiesFromTripData>, name: string) {
  return activities.filter((activity) => activity.name === name);
}

const EXPECTED_ACTIVITY_COUNT_CARD_REPRO = 5;

describe('generateActivitiesFromTripData - transport inclusion', () => {
  it('keeps a late-night airport transfer that lands a day before check-in (card #155)', () => {
    const trip = buildTrip({
      start_date: '2026-08-04',
      end_date: '2026-08-10',
      flights: [
        buildFlight({ flight_type: 'heen', departure_time: '20:00' }),
        buildFlight({ flight_type: 'terug', departure_time: '15:00' }),
      ],
      accommodations: [
        buildAccommodation({ check_in_date: '2026-08-05', check_out_date: '2026-08-10' }),
      ],
      transport: [
        buildTransport({
          route_name: 'Bus Luchthaven-Hotel',
          transport_date: '2026-08-04',
          transport_time: '23:45',
        }),
      ],
    });

    const activities = generateActivitiesFromTripData(trip);

    const transfer = findActivity(activities, 'Bus Luchthaven-Hotel');
    expect(transfer).toHaveLength(1);
    expect(transfer[0]).toMatchObject({ date: '2026-08-04', time: '23:45' });

    expect(findActivity(activities, 'Inchecken hotel Mekka')[0]).toMatchObject({
      date: '2026-08-05',
    });

    // Regression baseline: flights and check-in/check-out still generated.
    expect(findActivity(activities, 'Heenvlucht')).toHaveLength(1);
    expect(findActivity(activities, 'Terugvlucht')).toHaveLength(1);
    expect(findActivity(activities, 'Uitchecken hotel Mekka')).toHaveLength(1);
    expect(activities).toHaveLength(EXPECTED_ACTIVITY_COUNT_CARD_REPRO);
  });

  it('does not duplicate a transport that already lands on the check-in date', () => {
    const trip = buildTrip({
      accommodations: [
        buildAccommodation({ check_in_date: '2026-08-05', check_out_date: '2026-08-10' }),
      ],
      transport: [
        buildTransport({
          route_name: 'Bus Luchthaven-Hotel',
          transport_date: '2026-08-05',
          transport_time: '09:00',
        }),
      ],
    });

    const activities = generateActivitiesFromTripData(trip);

    expect(findActivity(activities, 'Bus Luchthaven-Hotel')).toHaveLength(1);
  });

  it('does not duplicate the two-accommodation checkout transports', () => {
    const trip = buildTrip({
      accommodations: [
        buildAccommodation({
          city: 'Mekka',
          check_in_date: '2026-08-05',
          check_out_date: '2026-08-08',
        }),
        buildAccommodation({
          city: 'Medina',
          check_in_date: '2026-08-08',
          check_out_date: '2026-08-12',
        }),
      ],
      transport: [
        buildTransport({
          route_name: 'Bus Mekka-Medina',
          transport_date: '2026-08-08',
          transport_time: '11:00',
        }),
        buildTransport({
          route_name: 'Bus Medina-Luchthaven',
          transport_date: '2026-08-12',
          transport_time: '16:00',
        }),
      ],
    });

    const activities = generateActivitiesFromTripData(trip);

    expect(findActivity(activities, 'Bus Mekka-Medina')).toHaveLength(1);
    expect(findActivity(activities, 'Bus Medina-Luchthaven')).toHaveLength(1);
  });

  it('includes a transport on an unmatched mid-trip date', () => {
    const trip = buildTrip({
      accommodations: [
        buildAccommodation({ check_in_date: '2026-08-05', check_out_date: '2026-08-10' }),
      ],
      transport: [
        buildTransport({
          route_name: 'Ziyarat tour',
          transport_date: '2026-08-07',
          transport_time: '12:00',
        }),
      ],
    });

    const activities = generateActivitiesFromTripData(trip);

    expect(findActivity(activities, 'Ziyarat tour')[0]).toMatchObject({
      date: '2026-08-07',
      time: '12:00',
    });
  });

  it('still generates transport activities when the trip has no accommodations', () => {
    const trip = buildTrip({
      accommodations: [],
      transport: [
        buildTransport({
          route_name: 'Bus zonder hotel',
          transport_date: '2026-08-04',
          transport_time: '10:00',
        }),
      ],
    });

    const activities = generateActivitiesFromTripData(trip);

    expect(findActivity(activities, 'Bus zonder hotel')[0]).toMatchObject({
      date: '2026-08-04',
      time: '10:00',
    });
  });
});
