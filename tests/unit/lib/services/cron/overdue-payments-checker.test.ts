import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface BookingFixture {
  id: string;
  booking_number: string;
  total_amount: number;
  organization_id: string;
  trip_id: string;
  trip: { id: string; start_date: string } | null;
}

// public.booking_balance.balance per booking id; absent = nothing paid yet.
let balanceByBooking: Record<string, number | null> = {};

function balanceRow(bookingId: string, totalAmount: number) {
  const open = bookingId in balanceByBooking ? balanceByBooking[bookingId] : totalAmount;
  if (open === null) {
    return { data: null, error: { message: 'booking_balance unavailable' } };
  }
  return {
    data: [
      {
        total_amount: totalAmount,
        received: totalAmount - open,
        refunded: 0,
        refund_pending: 0,
        net_paid: totalAmount - open,
        balance: open,
      },
    ],
    error: null,
  };
}

function rpcFake(procedure: string, args: { p_booking_id: string }) {
  if (procedure === 'booking_balance') {
    const booking = bookingsFixture.find((row) => row.id === args.p_booking_id);
    return Promise.resolve(balanceRow(args.p_booking_id, booking?.total_amount ?? 0));
  }
  return raiseAlertMock(procedure, args);
}

let bookingsFixture: BookingFixture[] = [];
let existingAlertBookingIds = new Set<string>();
// Card #297 (PLAT-225): alerts are raised through rpc_raise_org_alert.
const raiseAlertMock = vi.fn(async (_procedure: string, args: { p_booking_id: string }) => {
  existingAlertBookingIds.add(args.p_booking_id);
  return { data: `alert-${args.p_booking_id}`, error: null };
});

function bookingsChain() {
  const chain = {
    eq: () => chain,
    not: () => chain,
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
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: rpcFake,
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
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
  bookingsFixture = [];
  balanceByBooking = {};
  existingAlertBookingIds = new Set();
  raiseAlertMock.mockClear();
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
    expect(raiseAlertMock).toHaveBeenCalledTimes(1);

    const secondRun = await checkOverduePayments();
    expect(secondRun.alertsCreated).toBe(0);
    expect(secondRun.alertsSkipped).toBe(1);
    expect(raiseAlertMock).toHaveBeenCalledTimes(1);
  });

  it('does not create an alert when the booking has no outstanding balance', async () => {
    bookingsFixture = [
      makeBooking({
        id: 'booking-paid',
        total_amount: 100,
      }),
    ];
    balanceByBooking = { 'booking-paid': 0 };

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');

    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(0);
    expect(raiseAlertMock).not.toHaveBeenCalled();
  });
});

describe('overdue checker reads booking_balance', () => {
  it('ignores a booking in credit (overpaid) and one it cannot read a balance for', async () => {
    bookingsFixture = [
      makeBooking({ id: 'booking-credit', total_amount: 100 }),
      makeBooking({ id: 'booking-unreadable', total_amount: 100 }),
    ];
    balanceByBooking = { 'booking-credit': -25, 'booking-unreadable': null };

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');
    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(0);
    expect(raiseAlertMock).not.toHaveBeenCalled();
  });

  it('alerts on a booking whose open amount only exists because of a refund', async () => {
    bookingsFixture = [makeBooking({ id: 'booking-refunded', total_amount: 100 })];
    balanceByBooking = { 'booking-refunded': 40 };

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');
    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(1);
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
    expect(raiseAlertMock).toHaveBeenCalledTimes(1);
    expect(raiseAlertMock).toHaveBeenCalledWith(
      'rpc_raise_org_alert',
      expect.objectContaining({
        p_booking_id: 'booking-within-window',
        p_category: 'financial',
        p_title: 'Betalingstermijn verstreken',
      }),
    );
  });
});

describe('PLAT-225: an open duplicate raised by a concurrent run', () => {
  it('counts a NULL rpc_raise_org_alert result as skipped, not created', async () => {
    bookingsFixture = [makeBooking({ id: 'booking-race' })];
    raiseAlertMock.mockResolvedValueOnce({ data: null as unknown as string, error: null });

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');
    const result = await checkOverduePayments();

    expect(result.alertsCreated).toBe(0);
    expect(result.alertsSkipped).toBe(1);
  });
});

describe('the days until departure in the alert text', () => {
  // the checker counts the days from local midnight; the server runs in UTC
  beforeEach(() => {
    vi.stubEnv('TZ', 'UTC');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    [1, 'Reis vertrekt over 1 dag.'],
    [DAYS_INSIDE_WINDOW, 'Reis vertrekt over 3 dagen.'],
  ])('are written to agree with %i', async (days, sentence) => {
    bookingsFixture = [makeBooking({ trip: { id: 'trip-1', start_date: daysFromNow(days) } })];

    const { checkOverduePayments } = await import('@/lib/services/cron/overdue-payments-checker');
    await checkOverduePayments();

    expect(raiseAlertMock).toHaveBeenCalledWith(
      'rpc_raise_org_alert',
      expect.objectContaining({ p_message: expect.stringContaining(sentence) }),
    );
  });
});
