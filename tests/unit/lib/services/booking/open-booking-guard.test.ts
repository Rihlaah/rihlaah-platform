import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Call {
  table: string;
  method: string;
  args: unknown[];
}

const calls: Call[] = [];
const results: Record<string, { data: unknown; error: { message: string } | null }> = {};
const expireMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'ilike', 'in', 'update']) {
        builder[method] = (...args: unknown[]) => {
          calls.push({ table, method, args });
          return builder;
        };
      }
      // Awaiting the builder (or its limit) resolves to the table's canned result.
      builder.limit = async () => results[table];
      builder.then = (resolve: (value: unknown) => void) => resolve(results[table]);
      return builder;
    },
  }),
}));
vi.mock('@/lib/services/booking/expire-open-checkout', () => ({
  expireOpenStripeCheckouts: expireMock,
}));

const { supersedeOpenBookingsForEmail, OPEN_BOOKING_MESSAGE } =
  await import('@/lib/services/booking/open-booking-guard');
const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

const LOOKUP = { organizationId: 'org-1', tripId: 'trip-1', email: 'Fatima_A@example.com' };
const EARLIER = [{ bookings: { id: 'bk-old', created_at: '2026-10-01T10:00:00Z' } }];

function callsTo(table: string, method: string): Call[] {
  return calls.filter((call) => call.table === table && call.method === method);
}

const KEY = '55555555-5555-4555-8555-555555555555';
const OTHER_KEY = '66666666-6666-4666-8666-666666666666';

function earlierBooking(id: string, keys: string[]) {
  return {
    bookings: {
      id,
      created_at: '2026-10-01T10:00:00Z',
      booking_create_requests: keys.map((idempotency_key) => ({ idempotency_key })),
    },
  };
}

// UC-PLAT-879: parallel requests with one Idempotency-Key must end in one
// booking. A request that supersedes the booking its twin just made frees the
// key again (the database treats a cancelled booking's key as free) and a second
// booking follows.
describe('supersedeOpenBookingsForEmail with an idempotency key (UC-PLAT-879)', () => {
  beforeEach(() => {
    calls.length = 0;
    expireMock.mockReset().mockResolvedValue(undefined);
    results.booking_pilgrims = { data: [], error: null };
    results.booking_payments = { data: [], error: null };
    results.bookings = { data: null, error: null };
  });

  it('leaves the pending booking that the same key made untouched', async () => {
    results.booking_pilgrims = { data: [earlierBooking('bk-same-key', [KEY])], error: null };

    await supersedeOpenBookingsForEmail({ ...LOOKUP, idempotencyKey: KEY });

    expect(callsTo('bookings', 'update')).toHaveLength(0);
    expect(callsTo('booking_payments', 'in')).toHaveLength(0);
    expect(expireMock).not.toHaveBeenCalled();
  });

  it('still cancels the earlier bookings that another key or no key made', async () => {
    results.booking_pilgrims = {
      data: [
        earlierBooking('bk-same-key', [KEY]),
        earlierBooking('bk-other-key', [OTHER_KEY]),
        earlierBooking('bk-no-key', []),
      ],
      error: null,
    };

    await supersedeOpenBookingsForEmail({ ...LOOKUP, idempotencyKey: KEY });

    expect(callsTo('bookings', 'in')[0].args).toEqual(['id', ['bk-other-key', 'bk-no-key']]);
    expect(expireMock).toHaveBeenCalledWith([
      { organizationId: 'org-1', bookingId: 'bk-other-key', createdAt: '2026-10-01T10:00:00Z' },
      { organizationId: 'org-1', bookingId: 'bk-no-key', createdAt: '2026-10-01T10:00:00Z' },
    ]);
  });

  it('does not let the booking of the same key trigger the paid-booking refusal', async () => {
    results.booking_pilgrims = { data: [earlierBooking('bk-same-key', [KEY])], error: null };
    results.booking_payments = { data: [{ id: 'pay-1' }], error: null };

    await expect(
      supersedeOpenBookingsForEmail({ ...LOOKUP, idempotencyKey: KEY }),
    ).resolves.toBeUndefined();
  });

  it('reads which key made each earlier booking in the same query, so no write can slip in between', async () => {
    await supersedeOpenBookingsForEmail({ ...LOOKUP, idempotencyKey: KEY });

    expect(callsTo('booking_pilgrims', 'select')[0].args).toEqual([
      'bookings!inner(id, created_at, booking_create_requests(idempotency_key))',
    ]);
  });

  it('keeps the plain lookup and cancels every earlier booking when the request has no key', async () => {
    results.booking_pilgrims = { data: EARLIER, error: null };

    await supersedeOpenBookingsForEmail(LOOKUP);
    await supersedeOpenBookingsForEmail({ ...LOOKUP, idempotencyKey: null });

    expect(callsTo('booking_pilgrims', 'select').map((call) => call.args)).toEqual([
      ['bookings!inner(id, created_at)'],
      ['bookings!inner(id, created_at)'],
    ]);
    expect(callsTo('bookings', 'in').map((call) => call.args)).toEqual([
      ['id', ['bk-old']],
      ['id', ['bk-old']],
    ]);
  });
});

describe('supersedeOpenBookingsForEmail', () => {
  beforeEach(() => {
    calls.length = 0;
    expireMock.mockReset().mockResolvedValue(undefined);
    results.booking_pilgrims = { data: [], error: null };
    results.booking_payments = { data: [], error: null };
    results.bookings = { data: null, error: null };
  });

  it('does nothing when the e-mail has no earlier pending booking', async () => {
    await expect(supersedeOpenBookingsForEmail(LOOKUP)).resolves.toBeUndefined();

    expect(callsTo('bookings', 'update')).toHaveLength(0);
    expect(expireMock).not.toHaveBeenCalled();
  });

  it('cancels an earlier unpaid pending booking and expires its checkout session', async () => {
    results.booking_pilgrims = { data: EARLIER, error: null };

    await supersedeOpenBookingsForEmail(LOOKUP);

    expect(callsTo('bookings', 'update')[0].args).toEqual([{ booking_status: 'cancelled' }]);
    expect(callsTo('bookings', 'in')[0].args).toEqual(['id', ['bk-old']]);
    expect(callsTo('bookings', 'eq')[0].args).toEqual(['booking_status', 'pending']);
    expect(expireMock).toHaveBeenCalledWith([
      { organizationId: 'org-1', bookingId: 'bk-old', createdAt: '2026-10-01T10:00:00Z' },
    ]);
  });

  it('refuses with the Dutch message when an earlier booking has a processing or paid payment', async () => {
    results.booking_pilgrims = { data: EARLIER, error: null };
    results.booking_payments = { data: [{ id: 'pay-1' }], error: null };

    const attempt = supersedeOpenBookingsForEmail(LOOKUP);

    await expect(attempt).rejects.toBeInstanceOf(BookingConflictError);
    await expect(attempt).rejects.toThrow(OPEN_BOOKING_MESSAGE);
    expect(OPEN_BOOKING_MESSAGE).toBe(
      'Er staat al een boeking open voor dit e-mailadres en deze reis.',
    );
    expect(callsTo('bookings', 'update')).toHaveLength(0);
    expect(callsTo('booking_payments', 'in')).toContainEqual({
      table: 'booking_payments',
      method: 'in',
      args: ['stripe_status', ['processing', 'paid', 'succeeded']],
    });
  });

  it('allows earlier paid or cancelled bookings by only looking at pending ones of the same trip and organization', async () => {
    await supersedeOpenBookingsForEmail(LOOKUP);

    const filters = callsTo('booking_pilgrims', 'eq').map((call) => call.args);
    expect(filters).toContainEqual(['bookings.booking_status', 'pending']);
    expect(filters).toContainEqual(['bookings.trip_id', 'trip-1']);
    expect(filters).toContainEqual(['bookings.organization_id', 'org-1']);
    expect(filters).toContainEqual(['type', 'main']);
  });

  it('matches the e-mail case-insensitively without treating "_" as a wildcard', async () => {
    await supersedeOpenBookingsForEmail(LOOKUP);

    expect(callsTo('booking_pilgrims', 'ilike')[0].args).toEqual([
      'email',
      'Fatima\\_A@example.com',
    ]);
  });

  it('skips every lookup for an empty e-mail', async () => {
    await supersedeOpenBookingsForEmail({ ...LOOKUP, email: '  ' });

    expect(calls).toHaveLength(0);
  });

  it('surfaces a failing lookup instead of letting a duplicate through', async () => {
    results.booking_pilgrims = { data: null, error: { message: 'boom' } };

    await expect(supersedeOpenBookingsForEmail(LOOKUP)).rejects.toThrow(
      'open booking lookup failed',
    );
  });

  it('surfaces a failing cancellation', async () => {
    results.booking_pilgrims = { data: EARLIER, error: null };
    results.bookings = { data: null, error: { message: 'locked' } };

    await expect(supersedeOpenBookingsForEmail(LOOKUP)).rejects.toThrow(
      'cancelling the earlier booking failed',
    );
  });
});
