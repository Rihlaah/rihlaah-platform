import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #270: the booking-failed retry page lets the pilgrim pick a different
// payment method than the one that just failed. booking-checkout-service.ts's
// resolvePaymentMethodTypes() reads the booking's *stored* payment_provider
// column (not anything from the checkout request body), so the chosen method
// has to be persisted first — gated by the exact same pending/unpaid check
// processCheckout() itself enforces, so a stale or already-settled booking_id
// can never be mutated through this path.
interface BookingFixture {
  id: string;
  booking_status: string;
  payment_status: string;
}

let booking: BookingFixture | null;

const { updateEqMock, updateMock } = vi.hoisted(() => ({
  updateEqMock: vi.fn(() => Promise.resolve({ error: null as { message: string } | null })),
  updateMock: vi.fn(),
}));

function makeQueryBuilder() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    single: () =>
      Promise.resolve(
        booking ? { data: booking, error: null } : { data: null, error: { message: 'not found' } },
      ),
    update: (payload: Record<string, string>) => {
      updateMock(payload);
      return { eq: updateEqMock };
    },
  };
  return builder;
}

const fromMock = vi.fn(() => makeQueryBuilder());

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

beforeEach(() => {
  booking = { id: 'bk-1', booking_status: 'pending', payment_status: 'unpaid' };
  updateMock.mockClear();
  updateEqMock.mockReset();
  updateEqMock.mockImplementation(() => Promise.resolve({ error: null }));
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/booking-payment-method-service');
}

describe('updateBookingPaymentProvider', () => {
  it('persists the new payment_provider for a pending, unpaid booking', async () => {
    const { updateBookingPaymentProvider } = await importService();

    await updateBookingPaymentProvider('bk-1', 'bancontact');

    expect(updateMock).toHaveBeenCalledWith({ payment_provider: 'bancontact' });
    expect(updateEqMock).toHaveBeenCalledWith('id', 'bk-1');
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
      booking = { id: 'bk-1', booking_status: bookingStatus, payment_status: 'unpaid' };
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
      booking = { id: 'bk-1', booking_status: 'pending', payment_status: paymentStatus };
      const { updateBookingPaymentProvider } = await importService();
      const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

      await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
        BookingConflictError,
      );
      expect(updateMock).not.toHaveBeenCalled();
    },
  );

  it('rejects with BookingConflictError when the update itself fails', async () => {
    updateEqMock.mockImplementation(() => Promise.resolve({ error: { message: 'db error' } }));
    const { updateBookingPaymentProvider } = await importService();
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');

    await expect(updateBookingPaymentProvider('bk-1', 'ideal')).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });
});
