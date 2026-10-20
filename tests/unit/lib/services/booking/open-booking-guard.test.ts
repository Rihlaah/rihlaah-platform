import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: Array<[string, ...unknown[]]> = [];
let result: { data: unknown[] | null; error: { message: string } | null };

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      calls.push(['from', table]);
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'ilike']) {
        builder[method] = (...args: unknown[]) => {
          calls.push([method, ...args]);
          return builder;
        };
      }
      builder.limit = async () => result;
      return builder;
    },
  }),
}));

const { assertNoOpenBookingForEmail, OPEN_BOOKING_MESSAGE } =
  await import('@/lib/services/booking/open-booking-guard');
const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

const LOOKUP = { organizationId: 'org-1', tripId: 'trip-1', email: 'Fatima_A@example.com' };

describe('assertNoOpenBookingForEmail', () => {
  beforeEach(() => {
    calls.length = 0;
    result = { data: [], error: null };
  });

  it('refuses with the Dutch message when a pending booking exists', async () => {
    result = { data: [{ id: 'p1' }], error: null };

    const attempt = assertNoOpenBookingForEmail(LOOKUP);

    await expect(attempt).rejects.toBeInstanceOf(BookingConflictError);
    await expect(attempt).rejects.toThrow(OPEN_BOOKING_MESSAGE);
    expect(OPEN_BOOKING_MESSAGE).toBe(
      'Er staat al een boeking open voor dit e-mailadres en deze reis.',
    );
  });

  it('allows a new booking when the earlier ones are paid or cancelled', async () => {
    await expect(assertNoOpenBookingForEmail(LOOKUP)).resolves.toBeUndefined();
  });

  it('only counts pending bookings of the same trip and organization', async () => {
    await assertNoOpenBookingForEmail(LOOKUP);

    expect(calls).toContainEqual(['eq', 'bookings.booking_status', 'pending']);
    expect(calls).toContainEqual(['eq', 'bookings.trip_id', 'trip-1']);
    expect(calls).toContainEqual(['eq', 'bookings.organization_id', 'org-1']);
    expect(calls).toContainEqual(['eq', 'type', 'main']);
  });

  it('matches the e-mail case-insensitively without treating "_" as a wildcard', async () => {
    await assertNoOpenBookingForEmail(LOOKUP);

    expect(calls).toContainEqual(['ilike', 'email', 'Fatima\\_A@example.com']);
  });

  it('skips the lookup for an empty e-mail', async () => {
    await assertNoOpenBookingForEmail({ ...LOOKUP, email: '  ' });
    expect(calls).toHaveLength(0);
  });

  it('surfaces a failing lookup instead of letting a duplicate through', async () => {
    result = { data: null, error: { message: 'boom' } };
    await expect(assertNoOpenBookingForEmail(LOOKUP)).rejects.toThrow('open booking lookup failed');
  });
});
