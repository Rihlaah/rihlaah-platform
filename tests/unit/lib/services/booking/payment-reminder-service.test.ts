import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The service transitively imports `@/lib/email` which spins up a Resend
// client at module load. Stub the key before the dynamic import in the
// tests so we never construct a real client.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const OUTSTANDING_CENTS = 287_700;

const rpcMock = vi.fn();
const updateEqMock = vi.fn(async () => ({ data: null, error: null }));
const updateMock = vi.fn(() => ({ eq: updateEqMock }));
const maybeSingleMock = vi.fn();

function buildSelectChain() {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    not: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: maybeSingleMock,
  };
  return chain;
}

const fromMock = vi.fn(() => ({
  ...buildSelectChain(),
  update: updateMock,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock, rpc: rpcMock }),
}));

const ORIGINAL_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

beforeEach(() => {
  rpcMock.mockReset();
  fromMock.mockClear();
  updateMock.mockClear();
  updateEqMock.mockClear();
  maybeSingleMock.mockReset();
  process.env.NEXT_PUBLIC_SITE_URL = 'https://preview.test';
});

afterEach(() => {
  vi.clearAllMocks();
  if (ORIGINAL_SITE_URL === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL_SITE_URL;
  }
});

describe('resolvePaymentLink', () => {
  it('reuses an existing pending link when one exists for the same amount', async () => {
    maybeSingleMock.mockResolvedValue({
      data: { payment_link: 'https://preview.test/pay/existing-id' },
      error: null,
    });

    const { resolvePaymentLink } = await import('@/lib/services/booking/payment-reminder-service');
    const link = await resolvePaymentLink('booking-1', OUTSTANDING_CENTS);

    expect(link).toBe('https://preview.test/pay/existing-id');
    // No new payment record created
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('creates a new payment link when no pending link exists for the requested amount', async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    rpcMock.mockResolvedValue({
      data: [{ payment_id: 'pay-uuid-99' }],
      error: null,
    });

    const { resolvePaymentLink } = await import('@/lib/services/booking/payment-reminder-service');
    const link = await resolvePaymentLink('booking-1', OUTSTANDING_CENTS);

    expect(link).toBe('https://preview.test/pay/pay-uuid-99');

    expect(rpcMock).toHaveBeenCalledTimes(1);
    const [rpcName, rpcArgs] = rpcMock.mock.calls[0]!;
    expect(rpcName).toBe('rpc_create_organizer_payment');
    expect(rpcArgs).toMatchObject({
      p_booking_id: 'booking-1',
      p_amount: OUTSTANDING_CENTS,
      p_payment_type: 'remainder',
      p_payment_provider: 'link',
      p_stripe_status: 'pending',
    });

    // The newly created row gets its payment_link written back via update().eq()
    expect(updateMock).toHaveBeenCalledWith({
      payment_link: 'https://preview.test/pay/pay-uuid-99',
    });
    expect(updateEqMock).toHaveBeenCalledWith('id', 'pay-uuid-99');
  });

  it('returns undefined when the create-payment RPC fails', async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: 'rpc exploded' },
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { resolvePaymentLink } = await import('@/lib/services/booking/payment-reminder-service');
    const link = await resolvePaymentLink('booking-1', OUTSTANDING_CENTS);

    expect(link).toBeUndefined();
    expect(updateMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('returns undefined when the RPC response has no payment id', async () => {
    maybeSingleMock.mockResolvedValue({ data: null, error: null });
    rpcMock.mockResolvedValue({
      data: [{}],
      error: null,
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { resolvePaymentLink } = await import('@/lib/services/booking/payment-reminder-service');
    const link = await resolvePaymentLink('booking-1', OUTSTANDING_CENTS);

    expect(link).toBeUndefined();
    expect(updateMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
