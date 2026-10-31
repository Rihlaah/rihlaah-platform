import { describe, expect, it } from 'vitest';

import { findTripBookingNumber } from '@/lib/services/trip/trip-booking-number';

import type { SupabaseClient } from '@supabase/supabase-js';

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

interface BookingFixture {
  booking_number: string | null;
  booking_status: string;
  created_at: string;
}

interface QueryLog {
  table?: string;
  filters: [string, string][];
}

function makeClient(
  bookings: BookingFixture[],
  error: { message: string } | null = null,
): { client: SupabaseClient; log: QueryLog } {
  const log: QueryLog = { filters: [] };
  const chain = {
    select: () => chain,
    eq: (column: string, value: string) => {
      log.filters.push([column, value]);
      return chain;
    },
    then: (resolve: (result: unknown) => void) =>
      resolve({ data: error ? null : bookings.map((booking) => ({ booking })), error }),
  };
  const client = {
    from: (table: string) => {
      log.table = table;
      return chain;
    },
  } as unknown as SupabaseClient;
  return { client, log };
}

describe('findTripBookingNumber', () => {
  it('reads booking_pilgrims for the pilgrim, scoped to bookings of the trip', async () => {
    const { client, log } = makeClient([]);

    await findTripBookingNumber(client, TRIP_ID, PILGRIM_ID);

    expect(log.table).toBe('booking_pilgrims');
    expect(log.filters).toEqual([
      ['pilgrim_id', PILGRIM_ID],
      ['booking.trip_id', TRIP_ID],
    ]);
  });

  it('returns the booking number of the only booking on the trip', async () => {
    const { client } = makeClient([
      { booking_number: 'umrah-2026625', booking_status: 'confirmed', created_at: '2026-10-29' },
    ]);

    await expect(findTripBookingNumber(client, TRIP_ID, PILGRIM_ID)).resolves.toBe('umrah-2026625');
  });

  it('returns null when the pilgrim has no booking on the trip', async () => {
    const { client } = makeClient([]);

    await expect(findTripBookingNumber(client, TRIP_ID, PILGRIM_ID)).resolves.toBeNull();
  });

  it('prefers the newest booking that is not cancelled', async () => {
    const { client } = makeClient([
      { booking_number: 'old', booking_status: 'confirmed', created_at: '2026-10-01' },
      { booking_number: 'cancelled', booking_status: 'cancelled', created_at: '2026-10-20' },
      { booking_number: 'new', booking_status: 'confirmed', created_at: '2026-10-10' },
    ]);

    await expect(findTripBookingNumber(client, TRIP_ID, PILGRIM_ID)).resolves.toBe('new');
  });

  it('falls back to the newest cancelled booking when every booking is cancelled', async () => {
    const { client } = makeClient([
      { booking_number: 'first', booking_status: 'cancelled', created_at: '2026-10-01' },
      { booking_number: 'second', booking_status: 'cancelled', created_at: '2026-10-05' },
    ]);

    await expect(findTripBookingNumber(client, TRIP_ID, PILGRIM_ID)).resolves.toBe('second');
  });

  it('returns null instead of throwing when the lookup fails', async () => {
    const { client } = makeClient([], { message: 'boom' });

    await expect(findTripBookingNumber(client, TRIP_ID, PILGRIM_ID)).resolves.toBeNull();
  });
});
