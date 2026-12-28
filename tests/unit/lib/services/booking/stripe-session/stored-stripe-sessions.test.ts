import { beforeEach, describe, expect, it, vi } from 'vitest';

// UC-CHAOS-031: parallel checkout calls for one booking claim it in the
// database (rihlaah-backend rpc_payment_initiate_stripe_exclusive); a call
// that finds another one starting a session refuses with a clean 409.

let rpcAnswer: { data: unknown; error: { message: string } | null };
const rpcMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => rpcAnswer);

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: rpcMock }),
}));

const { initiateStripePayment } =
  await import('@/lib/services/booking/stripe-session/stored-stripe-sessions');

const INPUT = { bookingId: 'bk-1', amount: 2000, paymentType: 'full' as const };

beforeEach(() => {
  rpcMock.mockClear();
  rpcAnswer = { data: 'pay-1', error: null };
});

describe('initiateStripePayment', () => {
  it('claims the booking through the exclusive initiate RPC', async () => {
    expect(await initiateStripePayment(INPUT)).toBe('pay-1');
    expect(rpcMock).toHaveBeenCalledWith('rpc_payment_initiate_stripe_exclusive', {
      p_booking_id: 'bk-1',
      p_amount: 2000,
      p_payment_type: 'full',
    });
  });

  it('refuses with CHECKOUT_IN_PROGRESS while another call starts the session', async () => {
    rpcAnswer = { data: null, error: { message: 'CHECKOUT_IN_PROGRESS: booking bk-1' } };

    await expect(initiateStripePayment(INPUT)).rejects.toMatchObject({
      code: 'CHECKOUT_IN_PROGRESS',
    });
  });

  it('refuses with BOOKING_NOT_PENDING for a booking that cannot be paid', async () => {
    rpcAnswer = { data: null, error: { message: 'BOOKING_NOT_PAYABLE: status cancelled/unpaid' } };

    await expect(initiateStripePayment(INPUT)).rejects.toMatchObject({
      code: 'BOOKING_NOT_PENDING',
    });
  });
});
