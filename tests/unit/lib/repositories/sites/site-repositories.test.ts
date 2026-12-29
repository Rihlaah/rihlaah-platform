// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #756: the site API reads name their columns (never `*`), scope by the
// organization, and show only the activities that are in the schedule.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const tripRepository = await import('@/lib/repositories/sites/site-trip-repository');
const itineraryRepository = await import('@/lib/repositories/sites/site-itinerary-repository');
const organizationRepository =
  await import('@/lib/repositories/sites/site-organization-repository');
const bookingRepository = await import('@/lib/repositories/sites/site-booking-repository');

beforeEach(() => {
  mocks.db = createFakeDb({
    trips: [
      { id: 't1', organization_id: 'org-a', slug: 'umrah', type: 'umrah' },
      { id: 't2', organization_id: 'org-b', slug: 'umrah', type: 'umrah' },
      { id: 't3', organization_id: 'org-a', slug: 'hadj', type: 'hajj' },
    ],
    activities: [
      { trip_id: 't1', name: 'Umrah', show_in_schedule: true },
      { trip_id: 't1', name: 'Intern overleg', show_in_schedule: false },
    ],
    trip_flights: [
      { trip_id: 't1', flight_type: 'heen', leg_order: 1 },
      { trip_id: 't1', flight_type: 'terug', leg_order: 1 },
      { trip_id: 't2', flight_type: 'heen', leg_order: 1 },
    ],
    trip_transport: [],
    trip_accommodations: [{ id: 'acc-1', trip_id: 't1' }],
    room_type_counts: [
      { id: 'r1', accommodation_id: 'acc-1' },
      { id: 'r-other', accommodation_id: 'acc-other' },
    ],
  });
});

const STANDARD_PRICE = 1500;

describe('site repositories', () => {
  it('finds a trip by slug only within the given organization', async () => {
    const trip = await tripRepository.findTripBySlug({ organizationId: 'org-b', slug: 'umrah' });

    expect(trip?.id).toBe('t2');
    expect(
      await tripRepository.findTripBySlug({ organizationId: 'org-c', slug: 'umrah' }),
    ).toBeNull();
  });

  it('knows no Hajj trip, by slug or by result id (card #766)', async () => {
    expect(
      await tripRepository.findTripBySlug({ organizationId: 'org-a', slug: 'hadj' }),
    ).toBeNull();
    expect(
      await bookingRepository.findResultTrip({ organizationId: 'org-a', tripId: 't3' }),
    ).toBeNull();
    expect(
      await bookingRepository.findResultTrip({ organizationId: 'org-a', tripId: 't1' }),
    ).toMatchObject({ id: 't1' });
  });

  it('returns only the activities shown in the schedule', async () => {
    const itinerary = await itineraryRepository.findItinerary('t1');

    expect(itinerary.activities.map((activity) => activity.name)).toEqual(['Umrah']);
  });

  it('groups the flights of the given trips in one read', async () => {
    const flightsPerTrip = await itineraryRepository.findFlightsPerTrip(['t1', 't3']);

    expect([...flightsPerTrip.keys()]).toEqual(['t1']);
    expect(flightsPerTrip.get('t1')).toHaveLength(2);
    expect(mocks.db!.selects.filter(({ columns }) => columns.includes('trip_id'))).toHaveLength(1);
  });

  it('reads no flights without trips', async () => {
    expect((await itineraryRepository.findFlightsPerTrip([])).size).toBe(0);
  });

  it('collects the room type ids of the trip accommodations only', async () => {
    expect([...(await tripRepository.findTripRoomTypeIds('t1'))]).toEqual(['r1']);
  });

  it('takes the lowest price of a trip from its standard hotels only', async () => {
    mocks.db!.tables.trip_accommodations = [
      { id: 'acc-1', trip_id: 't1', upgrade_of_id: null },
      { id: 'acc-up', trip_id: 't1', upgrade_of_id: 'acc-1' },
    ];
    mocks.db!.tables.room_type_counts = [
      { accommodation_id: 'acc-up', price_per_person: 100, is_bookable: true },
      { accommodation_id: 'acc-1', price_per_person: STANDARD_PRICE, is_bookable: true },
    ];

    expect((await tripRepository.findMinPricePerTrip(['t1'])).get('t1')).toBe(STANDARD_PRICE);
  });

  it('never selects every column', async () => {
    await Promise.all([
      tripRepository.findTripBySlug({ organizationId: 'org-a', slug: 'umrah' }),
      tripRepository.findTripSettings('t1'),
      tripRepository.findOrganizationBookingSettings('org-a'),
      tripRepository.findAccommodations('t1'),
      tripRepository.findOfferedRoomTypes(['acc-1']),
      tripRepository.findTripRoomTypeIds('t1'),
      tripRepository.findMinPricePerTrip(['t1']),
      itineraryRepository.findItinerary('t1'),
      itineraryRepository.findFlightsPerTrip(['t1']),
      organizationRepository.findOrganizationProfile('org-a'),
    ]);

    expect(mocks.db!.selects.length).toBeGreaterThan(0);
    for (const { columns } of mocks.db!.selects) {
      expect(columns).not.toMatch(/(^|[\s,(])\*/);
    }
  });

  it('throws on a failed read instead of answering empty', async () => {
    mocks.db!.failing.add('trips');

    await expect(
      tripRepository.findTripBySlug({ organizationId: 'org-a', slug: 'umrah' }),
    ).rejects.toThrow('site API read failed');
  });
});
