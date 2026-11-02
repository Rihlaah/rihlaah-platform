import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #270: the booking-failed retry page lets the pilgrim pick a different
// payment method than the one that just failed. booking-checkout-service.ts's
// resolvePaymentMethodTypes() reads the booking's *stored* payment_provider
// column (not anything from the checkout request body), so the chosen method
// has to be persisted first — gated by the exact same pending/unpaid check
// processCheckout() itself enforces, so a stale or already-settled booking_id
// can never be mutated through this path.
//
// Two security properties this suite covers:
//   1. Server-side allow-list: the chosen provider must actually be offered
//      by the trip/org's resolved payment_providers config (reusing
//      resolvePaymentProviders), not just be one of the 4 canonical values
//      the request schema accepts.
//   2. Atomic guard: the UPDATE itself is scoped to
//      booking_status='pending' AND payment_status='unpaid', so a webhook
//      that settles the booking between the initial read and this write
//      can never be overridden by a late retry request.
interface BookingFixture {
  id: string;
  booking_status: string;
  payment_status: string;
  trip_id: string;
  organization_id: string;
  booking_number: string;
}

let booking: BookingFixture | null;
let tripRow: { start_date: string | null } | null;
let tripSettings: { payment_providers: Record<string, boolean> | null } | null;
let orgSettings: { payment_providers_default: Record<string, boolean> | null } | null;
let processorSettings: {
  payment_processor: string;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean | null;
  mollie_profile_id?: string | null;
  mollie_methods: Record<string, string>;
} | null;

const { updateMock, updateEqMock, updateSelectMock } = vi.hoisted(() => ({
  updateMock: vi.fn(),
  updateEqMock: vi.fn(),
  updateSelectMock: vi.fn(() =>
    Promise.resolve({ data: [{ id: 'bk-1' }] as { id: string }[] | null, error: null as unknown }),
  ),
}));

function makeUpdateChain() {
  const chain = {
    eq: (...args: unknown[]) => {
      updateEqMock(...args);
      return chain;
    },
    select: () => updateSelectMock(),
  };
  return chain;
}

function makeBookingsTable() {
  return {
    select: () => ({
      eq: () => ({
        single: () =>
          Promise.resolve(
            booking
              ? { data: booking, error: null }
              : { data: null, error: { message: 'not found' } },
          ),
      }),
    }),
    update: (payload: Record<string, string>) => {
      updateMock(payload);
      return makeUpdateChain();
    },
  };
}

function makeSettingsTable(row: unknown) {
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: row, error: null }),
      }),
    }),
  };
}

function makeQueryBuilder(table: string) {
  if (table === 'bookings') {
    return makeBookingsTable();
  }
  if (table === 'trip_booking_settings') {
    return makeSettingsTable(tripSettings);
  }
  if (table === 'trips') {
    return makeSettingsTable(tripRow);
  }
  if (table === 'organization_booking_settings') {
    return makeSettingsTable(orgSettings);
  }
  if (table === 'organizations') {
    return makeSettingsTable(processorSettings);
  }
  throw new Error(`Unexpected table: ${table}`);
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const { createCashBookingAlertMock } = vi.hoisted(() => ({
  createCashBookingAlertMock: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/lib/services/booking/creation/cash-alert-creator', () => ({
  createCashBookingAlert: createCashBookingAlertMock,
}));

beforeEach(() => {
  booking = {
    id: 'bk-1',
    booking_status: 'pending',
    payment_status: 'unpaid',
    trip_id: 'trip-1',
    organization_id: 'org-1',
    booking_number: 'BK-001',
  };
  tripRow = { start_date: '2099-06-01' };
  tripSettings = null;
  orgSettings = { payment_providers_default: { ideal: true, bancontact: true, cash: true } };
  processorSettings = null;
  updateMock.mockClear();
  updateEqMock.mockClear();
  updateSelectMock.mockReset();
  updateSelectMock.mockImplementation(() =>
    Promise.resolve({ data: [{ id: 'bk-1' }], error: null }),
  );
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/booking-payment-method-service');
}

describe('updateBookingPaymentProvider', () => {
  it('persists the new payment_provider for a pending, unpaid booking with an offered method', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'bancontact');

    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'bancontact' });
  });

  it('scopes the update itself to id + pending + unpaid (atomic guard)', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'ideal');

    expect(updateEqMock).toHaveBeenCalledWith('id', 'bk-1');
    expect(updateEqMock).toHaveBeenCalledWith('booking_status', 'pending');
    expect(updateEqMock).toHaveBeenCalledWith('payment_status', 'unpaid');
  });

  it('rejects with BookingConflictError when the conditional update matches 0 rows (settled mid-flight)', async () => {
    updateSelectMock.mockImplementation(() => Promise.resolve({ data: [], error: null }));
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });

  it('refuses a booking whose trip has departed with TRIP_NOT_BOOKABLE (card #563)', async () => {
    tripRow = { start_date: '2020-01-01' };
    const { updateBookingPaymentProvider } = await importService();

    await expect(updateBookingPaymentProvider('bk-1', 'cash')).rejects.toMatchObject({
      code: 'TRIP_NOT_BOOKABLE',
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(createCashBookingAlertMock).not.toHaveBeenCalled();
  });

  it('rejects with BookingNotFoundError when the booking does not exist', async () => {
    booking = null;
    const { updateBookingPaymentProvider } = await importService();
    const { BookingNotFoundError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-missing', 'ideal')).rejects.toBeInstanceOf(
      BookingNotFoundError,
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it.each(['confirmed', 'cancelled'])(
    'rejects with BookingConflictError when booking_status is %s',
    async (bookingStatus) => {
      booking = {
        id: 'bk-1',
        booking_status: bookingStatus,
        payment_status: 'unpaid',
        trip_id: 'trip-1',
        organization_id: 'org-1',
        booking_number: 'BK-001',
      };
      const { updateBookingPaymentProvider } = await importService();
      const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

      await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
        BookingConflictError,
      );
      expect(updateMock).not.toHaveBeenCalled();
    },
  );

  it.each(['paid', 'deposit_paid', 'failed'])(
    'rejects with BookingConflictError when payment_status is %s',
    async (paymentStatus) => {
      booking = {
        id: 'bk-1',
        booking_status: 'pending',
        payment_status: paymentStatus,
        trip_id: 'trip-1',
        organization_id: 'org-1',
        booking_number: 'BK-001',
      };
      const { updateBookingPaymentProvider } = await importService();
      const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

      await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
        BookingConflictError,
      );
      expect(updateMock).not.toHaveBeenCalled();
    },
  );

  it('rejects with BookingConflictError when the update query itself errors', async () => {
    updateSelectMock.mockImplementation(() =>
      Promise.resolve({ data: null, error: { message: 'db error' } }),
    );
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });

  // --- Server-side provider allow-list (orchestrator review fix #1) ---

  it('accepts the generic online provider for a Stripe org that offers online methods', async () => {
    processorSettings = {
      payment_processor: 'stripe',
      stripe_account_id: 'acct_1',
      stripe_charges_enabled: true,
      mollie_methods: {},
    };
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'online');

    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'online' });
  });

  // Card #297: the same readiness rule as booking create and checkout.
  it('rejects online for a Stripe org without a connected account', async () => {
    processorSettings = { payment_processor: 'stripe', mollie_methods: {} };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'online')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });

  it('rejects a specific online method for a Stripe org', async () => {
    processorSettings = { payment_processor: 'stripe', mollie_methods: {} };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });

  it('rejects with BookingConflictError when the org disables the chosen provider', async () => {
    orgSettings = { payment_providers_default: { ideal: true, bancontact: true, cash: false } };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'cash')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('rejects with BookingConflictError when the provider is absent from the config entirely', async () => {
    orgSettings = { payment_providers_default: { ideal: true } };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'creditcard')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('accepts a provider enabled by the org default', async () => {
    orgSettings = { payment_providers_default: { cash: true } };
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'cash');

    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ payment_provider: 'cash' }));
  });

  it('prefers the trip-level override over the org default (reuses resolvePaymentProviders)', async () => {
    orgSettings = { payment_providers_default: { ideal: true, bancontact: true } };
    tripSettings = { payment_providers: { bancontact: true } };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    // The trip override only lists bancontact, so iDEAL (org-enabled but not
    // trip-enabled) must be rejected once the override is in play.
    await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
    expect(updateMock).not.toHaveBeenCalled();

    await updateBookingPaymentProvider('bk-1', 'bancontact');
    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'bancontact' });
  });

  // --- Cash retry confirms the booking (review round 2) ---
  // rpc_create_booking_with_pilgrims inserts a cash booking straight as
  // booking_status='confirmed' (Stripe bookings stay 'pending' until the
  // webhook). A retry that switches to cash never goes through that RPC or
  // a webhook, so this write has to confirm it — otherwise the pilgrim sees
  // the success page while the booking stays 'pending' forever.

  it('confirms the booking in the same guarded update when switching to cash', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'cash');

    expect(updateMock).toHaveBeenCalledWith({
      payment_provider: 'cash',
      booking_status: 'confirmed',
    });
    expect(updateEqMock).toHaveBeenCalledWith('booking_status', 'pending');
    expect(updateEqMock).toHaveBeenCalledWith('payment_status', 'unpaid');
  });

  it('raises the cash-verification org alert like a fresh cash booking does', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'cash');

    expect(createCashBookingAlertMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      tripId: 'trip-1',
      bookingId: 'bk-1',
      bookingNumber: 'BK-001',
    });
  });

  it('leaves booking_status untouched and raises no alert for an online method', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'ideal');

    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'ideal' });
    expect(createCashBookingAlertMock).not.toHaveBeenCalled();
  });

  it('raises no alert when the cash update matches 0 rows', async () => {
    updateSelectMock.mockImplementation(() => Promise.resolve({ data: [], error: null }));
    const { updateBookingPaymentProvider } = await importService();

    await expect(updateBookingPaymentProvider('bk-1', 'cash')).rejects.toThrow();
    expect(createCashBookingAlertMock).not.toHaveBeenCalled();
  });
});

// Card #307: the PATCH guard filters Mollie methods exactly like the
// checkout page, so a method Mollie has not activated cannot be chosen.
describe('updateBookingPaymentProvider on a Mollie organization', () => {
  it('rejects a method Mollie has not activated', async () => {
    processorSettings = {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: { ideal: 'activated', bancontact: 'pending-review' },
    };
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'bancontact')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('still accepts an activated method and cash', async () => {
    processorSettings = {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: { ideal: 'activated', bancontact: 'pending-review' },
    };
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'ideal');
    await updateBookingPaymentProvider('bk-1', 'cash');

    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'ideal' });
    expect(updateMock).toHaveBeenCalledWith({
      payment_provider: 'cash',
      booking_status: 'confirmed',
    });
  });
});
