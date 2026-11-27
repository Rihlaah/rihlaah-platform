import { beforeEach, describe, expect, it, vi } from 'vitest';

interface TableResult {
  data: unknown;
}

const tables: Record<string, TableResult> = {};
const sendBrandedBookingConfirmationMock = vi.fn();

function buildQuery(table: string) {
  const result = tables[table] ?? { data: null };
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'or']) {
    chain[method] = () => chain;
  }
  chain.single = () => Promise.resolve(result);
  chain.maybeSingle = () => Promise.resolve(result);
  chain.then = (resolve: (value: TableResult) => unknown) => resolve(result);
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => buildQuery(table) }),
}));
vi.mock('@/lib/email', () => ({
  sendBrandedBookingConfirmation: sendBrandedBookingConfirmationMock,
}));
vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: vi.fn().mockResolvedValue([]),
}));

const TOTAL = 3250;
const FRACTION_TOTAL = 3333;
const input = {
  bookingId: 'b-1',
  token: 'tok',
  organizationId: 'org-1',
  branding: { companyName: 'Test Reizen' },
};

function seedBooking(paymentProvider: string, totalAmount: number) {
  tables.bookings = {
    data: {
      id: 'b-1',
      booking_number: 'RIH-1',
      total_amount: totalAmount,
      deposit_amount: null,
      discount_amount: 0,
      payment_method: 'full',
      payment_provider: paymentProvider,
      room_selection: [],
      extras_selection: [],
      person_types_snapshot: null,
      trip: { id: 'trip-1', trip_name: 'Hajj', start_date: '2026-06-01', end_date: '2026-06-15' },
      discount_code: null,
    },
  };
  tables.booking_pilgrims = {
    data: [
      { id: 'p-1', first_name: 'A', last_name: 'B', email: 'test@example.test', type: 'main' },
    ],
  };
  tables.booking_payments = { data: [] };
}

async function sentOfficeDeposit() {
  const { sendBookingConfirmation } =
    await import('@/lib/services/internal/internal-booking-confirmation-service');
  await sendBookingConfirmation(input);
  return sendBrandedBookingConfirmationMock.mock.calls[0][0].officeDeposit;
}

beforeEach(() => {
  for (const key of Object.keys(tables)) {
    delete tables[key];
  }
  sendBrandedBookingConfirmationMock.mockReset().mockResolvedValue({ success: true });
});

describe('sendBookingConfirmation office deposit', () => {
  it('uses the trip percentage and rounds the amount to cents', async () => {
    seedBooking('cash', FRACTION_TOTAL);
    tables.trip_booking_settings = { data: { deposit_percentage: 12.5 } };
    tables.organization_booking_settings = { data: { deposit_percentage_default: 25 } };

    expect(await sentOfficeDeposit()).toEqual({ percentage: 12.5, amount: 416.63 });
  });

  it('falls back to the organization default percentage', async () => {
    seedBooking('contant', TOTAL);
    tables.trip_booking_settings = { data: { deposit_percentage: null } };
    tables.organization_booking_settings = { data: { deposit_percentage_default: 25 } };

    expect(await sentOfficeDeposit()).toEqual({ percentage: 25, amount: 812.5 });
  });

  it('passes no deposit when both percentages are empty', async () => {
    seedBooking('cash', TOTAL);
    tables.trip_booking_settings = { data: { deposit_percentage: null } };
    tables.organization_booking_settings = { data: { deposit_percentage_default: null } };

    expect(await sentOfficeDeposit()).toBeNull();
  });

  it('passes no deposit for online payments', async () => {
    seedBooking('stripe', TOTAL);
    tables.trip_booking_settings = { data: { deposit_percentage: 25 } };

    expect(await sentOfficeDeposit()).toBeNull();
  });
});
