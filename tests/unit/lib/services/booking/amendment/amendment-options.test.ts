/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BAGGAGE,
  booking,
  changes,
  extraLine,
  IDS,
  person,
  personExtra,
  room,
  tripOffer,
} from './amendment-fixtures';

const loadAmendmentInput = vi.fn();
const fetchOrganizationBooking = vi.fn();
const tripRows = vi.fn();
const tripFilters = vi.fn();

vi.mock('@/lib/services/booking/amendment/amendment-input-loader', () => ({
  loadAmendmentInput: (...args: unknown[]) => loadAmendmentInput(...args),
}));
vi.mock('@/lib/services/booking/amendment/amendment-booking-loader', () => ({
  fetchOrganizationBooking: (...args: unknown[]) => fetchOrganizationBooking(...args),
}));
vi.mock('@/lib/supabase/admin', () => {
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      tripFilters(column, value);
      return builder;
    },
    order: () => Promise.resolve({ data: tripRows(), error: null }),
  };
  return { getSupabaseAdmin: () => ({ from: () => builder }) };
});

const yassin = person(1, ['Yassin', 'Bakkali'], {
  type: 'main',
  email: 'wa01@example.com',
  preferred_roomtype: '2-persoonskamer',
});
const samira = person(2, ['Samira', 'Bakkali'], { preferred_roomtype: '2-persoonskamer' });

const bookingA = booking({
  totalAmount: 3150,
  depositAmount: 945,
  persons: [yassin, samira],
  roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
  extrasSelection: [extraLine(BAGGAGE, 2, 75)],
  personExtras: [personExtra(yassin.id, 1), personExtra(samira.id, 1)],
});

const DEPARTED_TRIP = '00000000-0000-4000-8000-000000000099';
const ARCHIVED_TRIP = '00000000-0000-4000-8000-000000000098';
const ENDED_TRIP = '00000000-0000-4000-8000-000000000097';

function tripRow(id: string, start: string, status = 'active', end = '2099-12-31') {
  return {
    id,
    trip_name: `Reis ${id.slice(-2)}`,
    start_date: start,
    end_date: end,
    status,
    organization_id: IDS.org,
  };
}

async function load(tripId: string | null = null) {
  const { loadAmendmentOptions } =
    await import('@/lib/services/booking/amendment/amendment-options');
  return loadAmendmentOptions({ bookingId: IDS.booking, organizationId: IDS.org, tripId });
}

describe('loadAmendmentOptions', () => {
  beforeEach(() => {
    fetchOrganizationBooking
      .mockReset()
      .mockResolvedValue({ id: IDS.booking, version: 7, booking_status: 'pending' });
    loadAmendmentInput.mockReset().mockResolvedValue({ booking: bookingA, changes: changes({}) });
    tripRows
      .mockReset()
      .mockReturnValue([
        tripRow(IDS.trip1, '2099-01-01'),
        tripRow(IDS.trip2, '2099-02-01'),
        tripRow(DEPARTED_TRIP, '2020-01-01'),
        tripRow(ARCHIVED_TRIP, '2099-03-01', 'archived'),
        tripRow(ENDED_TRIP, '2019-01-01', 'active', '2019-01-15'),
      ]);
  });

  it('offers Umrah trips only as the trip to move to (card #766)', async () => {
    tripFilters.mockClear();

    await load();

    expect(tripFilters).toHaveBeenCalledWith('type', 'umrah');
  });

  it('asks the loader with the booking’s own version and no trip change', async () => {
    await load();
    expect(loadAmendmentInput).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId: IDS.booking,
        request: expect.objectContaining({ expected_version: 7, trip_change: null }),
      }),
    );
  });

  it('lists persons with their booked room type and the extras they hold', async () => {
    const options = await load();
    expect(options.version).toBe(7);
    expect(options.persons).toEqual([
      expect.objectContaining({
        booking_pilgrim_id: yassin.id,
        type: 'main',
        email: 'wa01@example.com',
        person_type_label: 'Volwassenen',
        room_places: 1,
        room_type_count_id: IDS.t1.two,
        room_type: '2-persoonskamer',
      }),
      expect.objectContaining({ booking_pilgrim_id: samira.id, room_type_count_id: IDS.t1.two }),
    ]);
    expect(options.extras_held).toEqual([
      expect.objectContaining({ booking_pilgrim_id: yassin.id, extra_code: BAGGAGE, quantity: 1 }),
      expect.objectContaining({ booking_pilgrim_id: samira.id, extra_code: BAGGAGE, quantity: 1 }),
    ]);
  });

  it('#814: offers every other trip, upcoming first, and labels the past ones', async () => {
    const options = await load();
    expect(options.trips.map((trip) => [trip.id, trip.past])).toEqual([
      [IDS.trip2, undefined],
      [ARCHIVED_TRIP, 'archived'],
      [DEPARTED_TRIP, 'departed'],
      [ENDED_TRIP, 'archived'],
    ]);
    expect(options.current_trip.id).toBe(IDS.trip1);
  });

  it('#814: passes the booking status for the payment link', async () => {
    expect((await load()).booking_status).toBe('pending');
  });

  it('lists the target trip’s offer and room suggestions on a trip change', async () => {
    loadAmendmentInput.mockResolvedValue({
      booking: bookingA,
      changes: changes({ trip_change: { to_trip_id: IDS.trip2 } }, { targetTrip: tripOffer('T2') }),
    });
    const options = await load(IDS.trip2);
    expect(options.offer_trip.id).toBe(IDS.trip2);
    expect(options.room_types.map((type) => type.id)).toContain(IDS.t2.two);
    expect(options.room_type_suggestions).toEqual([
      { booking_pilgrim_id: yassin.id, room_type_count_id: IDS.t2.two },
      { booking_pilgrim_id: samira.id, room_type_count_id: IDS.t2.two },
    ]);
    expect(options.person_types).toEqual([
      { name: 'Volwassenen', label: 'Volwassene', room_places: 1 },
      { name: "Baby's", label: 'Baby', room_places: 0 },
    ]);
  });

  it('#839: lists a room type of several hotels once, the booked row first', async () => {
    const twin = { id: 'other-hotel', room_type: '2-persoonskamer', price_per_person: 1700 };
    const offer = tripOffer('T1');
    const currentTrip = { ...offer, roomTypes: [twin, ...offer.roomTypes] };
    loadAmendmentInput.mockResolvedValue({
      booking: bookingA,
      changes: changes({}, { currentTrip }),
    });

    const doubles = (await load()).room_types.filter((type) => type.room_type === twin.room_type);

    expect(doubles.map((type) => type.id)).toEqual([IDS.t1.two]);
  });
});
