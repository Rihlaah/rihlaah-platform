import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface BookingFixture {
  id: string;
  booking_number: string;
  total_amount: number;
  organization_id: string;
  trip_id: string;
  trip: { id: string; start_date: string } | null;
  booking_payments: {
    id: string;
    amount: number;
    stripe_status: string | null;
    payment_provider: string | null;
  }[];
}

let bookingsFixture: BookingFixture[] = [];
let existingAlertBookingIds = new Set<string>();
const insertMock = vi.fn(async (payload: { booking_id: string }) => {
  existingAlertBookingIds.add(payload.booking_id);
  return { error: null };
});

function bookingsChain() {
  const chain = {
    eq: () => chain,
    neq: () => chain,
    then: (resolve: (value: { data: BookingFixture[]; error: null }) => void) =>
      resolve({ data: bookingsFixture, error: null }),
  };
  return chain;
}

function orgAlertsSelectChain() {
  let bookingId: string | undefined;
  const chain = {
    eq: (column: string, value: unknown) => {
      if (column === 'booking_id') {
        bookingId = value as string;
      }
      return chain;
    },
    maybeSingle: async () => ({
      data:
        bookingId && existingAlertBookingIds.has(bookingId) ? { id: `alert-${bookingId}` } : null,
      error: null,
    }),
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'bookings') {
        return { select: () => bookingsChain() };
      }
      if (table === 'org_alerts') {
        return {
          select: () => orgAlertsSelectChain(),
          insert: insertMock,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

const FIXED_NOW = new Date('2026-06-06T12:00:00Z');

function daysFromNow(days: number): string {
  const date = new Date(FIXED_NOW);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

const DAYS_INSIDE_WINDOW = 3;
const DAYS_OUTSIDE_WINDOW = 30;

function makeBooking(overrides: Partial<BookingFixture>): BookingFixture {
  return {
    id: 'booking-1',
    booking_number: 'BK-001',
    total_amount: 500,
    organization_id: 'org-1',
    trip_id: 'trip-1',
    trip: { id: 'trip-1', start_date: daysFromNow(DAYS_INSIDE_WINDOW) },
    booking_payments: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
  bookingsFixture = [];
  existingAlertBookingIds = new Set();
  insertMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('TC-EDGE-07: overdue payment alert deduplication', () => {
  it('creates an alert on the first run and skips it on the second run', async () => {
    bookingsFixture = [
      makeBooking({
        id: 'booking-dedup',
        trip: { id: 'trip-1', start_date: daysFromNow(DAYS_INSIDE_WINDOW) },
      }),
    ];

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');

    const firstRun = await checkOverduePayments();
    expect(firstRun.alertsCreated).toBe(1);
    expect(insertMock).toHaveBeenCalledTimes(1);

    const secondRun = await checkOverduePayments();
    expect(secondRun.alertsCreated).toBe(0);
    expect(secondRun.alertsSkipped).toBe(1);
    expect(insertMock).toHaveBeenCalledTimes(1);
  });

  it('does not create an alert when the booking has no outstanding balance', async () => {
    bookingsFixture = [
      makeBooking({
        id: 'booking-paid',
        total_amount: 100,
        booking_payments: [
          { id: 'pay-1', amount: 100, stripe_status: 'paid', payment_provider: 'stripe' },
        ],
      }),
    ];

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');

    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(0);
    expect(insertMock).not.toHaveBeenCalled();
  });
});

describe('TC-EDGE-11: overdue checker only considers trips within the 7-day window', () => {
  it('creates an alert for a trip departing within the window and skips one departing far in the future', async () => {
    bookingsFixture = [
      makeBooking({
        id: 'booking-within-window',
        trip_id: 'trip-within',
        trip: { id: 'trip-within', start_date: daysFromNow(DAYS_INSIDE_WINDOW) },
      }),
      makeBooking({
        id: 'booking-outside-window',
        trip_id: 'trip-outside',
        trip: { id: 'trip-outside', start_date: daysFromNow(DAYS_OUTSIDE_WINDOW) },
      }),
    ];

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');

    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(1);
    expect(result.checked).toBe(1);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ booking_id: 'booking-within-window' }),
    );
  });
});
