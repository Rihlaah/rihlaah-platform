/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IDS, request, tripOffer } from './amendment-fixtures';

const fetchOrganizationBooking = vi.fn();
const fetchOrganizationTrip = vi.fn();

vi.mock('@/lib/services/booking/amendment/amendment-booking-loader', () => ({
  fetchOrganizationBooking: (...args: unknown[]) => fetchOrganizationBooking(...args),
  fetchBookingPersons: vi.fn(async () => []),
  fetchPersonExtraRows: vi.fn(async () => []),
  fetchDiscountCodeRow: vi.fn(async () => null),
  fetchAssignedPilgrimIds: vi.fn(async () => []),
  discountAppliesToTrip: vi.fn(async () => true),
}));
vi.mock('@/lib/services/booking/amendment/amendment-trip-loader', () => ({
  fetchOrganizationTrip: (...args: unknown[]) => fetchOrganizationTrip(...args),
  loadTripOffer: vi.fn(async (trip: { id: string }) =>
    tripOffer(trip.id === IDS.trip2 ? 'T2' : 'T1'),
  ),
}));

const FUTURE = '2099-01-01';
const PAST = '2020-01-01';

function tripRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    trip_name: 'Reis',
    start_date: FUTURE,
    end_date: '2099-01-15',
    status: 'active',
    organization_id: IDS.org,
    ...overrides,
  };
}

const bookingRow = { id: IDS.booking, trip_id: IDS.trip1, version: 7, booking_status: 'confirmed' };

async function load(body: Record<string, unknown> = {}) {
  const { loadAmendmentInput } =
    await import('@/lib/services/booking/amendment/amendment-input-loader');
  return loadAmendmentInput({
    bookingId: IDS.booking,
    organizationId: IDS.org,
    request: request(body),
  });
}

describe('loadAmendmentInput — refusals', () => {
  beforeEach(() => {
    fetchOrganizationBooking.mockReset().mockResolvedValue(bookingRow);
    fetchOrganizationTrip.mockReset().mockImplementation(async (id: string) => tripRow(id));
  });

  it('loads a booking on an open trip', async () => {
    const loaded = await load();
    expect(loaded.booking.version).toBe(7);
    expect(loaded.changes.targetTrip).toBeNull();
  });

  it.each([
    ['BOOKING_CANCELLED', { booking_status: 'cancelled' }, {}],
    ['VERSION_MISMATCH', { version: 8 }, {}],
    ['TRIP_DEPARTED', {}, { start_date: PAST, end_date: '2099-01-01' }],
    ['TRIP_ARCHIVED', {}, { status: 'archived' }],
  ])('refuses with %s', async (code, bookingOverrides, tripOverrides) => {
    fetchOrganizationBooking.mockResolvedValue({ ...bookingRow, ...bookingOverrides });
    fetchOrganizationTrip.mockImplementation(async (id: string) => tripRow(id, tripOverrides));
    await expect(load()).rejects.toMatchObject({ name: 'AmendmentRefusalError', code });
  });

  it('refuses a target trip of another organization', async () => {
    fetchOrganizationTrip.mockImplementation(async (id: string) =>
      id === IDS.trip2 ? null : tripRow(id),
    );
    await expect(load({ trip_change: { to_trip_id: IDS.trip2 } })).rejects.toMatchObject({
      code: 'TRIP_OTHER_ORGANIZATION',
    });
  });

  it('refuses a departed target trip', async () => {
    fetchOrganizationTrip.mockImplementation(async (id: string) =>
      tripRow(id, id === IDS.trip2 ? { start_date: PAST } : {}),
    );
    await expect(load({ trip_change: { to_trip_id: IDS.trip2 } })).rejects.toMatchObject({
      code: 'TARGET_TRIP_DEPARTED',
    });
  });

  it('loads the target trip offer on a trip change', async () => {
    const loaded = await load({ trip_change: { to_trip_id: IDS.trip2 } });
    expect(loaded.changes.targetTrip?.trip.id).toBe(IDS.trip2);
  });
});
