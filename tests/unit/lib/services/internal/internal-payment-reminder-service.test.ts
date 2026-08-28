import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The service transitively imports `@/lib/email` which spins up a Resend
// client at module load. Stub the key so we never construct a real client.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const OUTSTANDING_BALANCE = 250;
const RESOLVED_PAYMENT_LINK = 'https://preview.test/pay/pay-uuid-42';
const TRIP_START_DATE_ISO = '2026-09-01';

const resolvePaymentLinkMock = vi.fn();
const sendBrandedPaymentReminderMock = vi.fn();
const singleMock = vi.fn();

vi.mock('@/lib/services/booking/payment-reminder-service', () => ({
  resolvePaymentLink: resolvePaymentLinkMock,
}));

vi.mock('@/lib/email', () => ({
  sendBrandedPaymentReminder: sendBrandedPaymentReminderMock,
}));

vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ success: true, branding: {} }),
}));

vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    single: () => singleMock(),
  };
  return { getSupabaseAdmin: () => ({ from: () => chain }) };
});

const validInput = {
  bookingId: 'b-1',
  customerEmail: 'booker@example.com',
  customerName: 'Anass Rihl',
  bookingNumber: 'BK-1',
  tripName: 'Test Trip',
  startDate: '2026-09-01',
  outstandingBalance: OUTSTANDING_BALANCE,
  organizationId: 'o-1',
};

beforeEach(() => {
  resolvePaymentLinkMock.mockReset();
  sendBrandedPaymentReminderMock.mockReset();
  singleMock.mockReset();
  // Booking belongs to the caller organization, with its trip's start date.
  singleMock.mockResolvedValue({
    data: { id: 'b-1', trip: { start_date: TRIP_START_DATE_ISO } },
    error: null,
  });
  sendBrandedPaymentReminderMock.mockResolvedValue({ success: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('sendPaymentReminder', () => {
  it('emails the resolved /pay/<paymentId> link instead of a dashboard URL', async () => {
    resolvePaymentLinkMock.mockResolvedValue(RESOLVED_PAYMENT_LINK);

    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');
    const result = await sendPaymentReminder(validInput);

    expect(result).toEqual({ success: true, email: validInput.customerEmail });
    expect(sendBrandedPaymentReminderMock).toHaveBeenCalledTimes(1);

    const emailArgs = sendBrandedPaymentReminderMock.mock.calls[0]![0];
    expect(emailArgs.paymentLink).toBe(RESOLVED_PAYMENT_LINK);
    expect(emailArgs.paymentLink).not.toContain('/dashboard/reiziger');
  });

  it('resolves the link for the booking and its outstanding balance', async () => {
    resolvePaymentLinkMock.mockResolvedValue(RESOLVED_PAYMENT_LINK);

    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');
    await sendPaymentReminder(validInput);

    expect(resolvePaymentLinkMock).toHaveBeenCalledWith('b-1', OUTSTANDING_BALANCE);
  });

  it('forwards the trip start date fetched from the booking lookup as startDateIso', async () => {
    resolvePaymentLinkMock.mockResolvedValue(RESOLVED_PAYMENT_LINK);

    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');
    await sendPaymentReminder(validInput);

    const emailArgs = sendBrandedPaymentReminderMock.mock.calls[0]![0];
    expect(emailArgs.startDateIso).toBe(TRIP_START_DATE_ISO);
  });

  it('forwards startDateIso as undefined when the booking has no linked trip', async () => {
    singleMock.mockResolvedValue({ data: { id: 'b-1', trip: null }, error: null });
    resolvePaymentLinkMock.mockResolvedValue(RESOLVED_PAYMENT_LINK);

    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');
    await sendPaymentReminder(validInput);

    const emailArgs = sendBrandedPaymentReminderMock.mock.calls[0]![0];
    expect(emailArgs.startDateIso).toBeUndefined();
  });

  it('throws InternalPaymentLinkError and sends no email when the link cannot be resolved', async () => {
    resolvePaymentLinkMock.mockResolvedValue(undefined);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { InternalPaymentLinkError } =
      await import('@/lib/services/internal/internal-service-errors');
    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');

    await expect(sendPaymentReminder(validInput)).rejects.toBeInstanceOf(InternalPaymentLinkError);
    expect(sendBrandedPaymentReminderMock).not.toHaveBeenCalled();

    consoleSpy.mockRestore();
  });

  it('does not attempt to resolve a link when the booking is not found', async () => {
    singleMock.mockResolvedValue({ data: null, error: { message: 'no rows' } });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    const { sendPaymentReminder } =
      await import('@/lib/services/internal/internal-payment-reminder-service');

    await expect(sendPaymentReminder(validInput)).rejects.toBeInstanceOf(InternalNotFoundError);
    expect(resolvePaymentLinkMock).not.toHaveBeenCalled();
    expect(sendBrandedPaymentReminderMock).not.toHaveBeenCalled();

    consoleSpy.mockRestore();
  });
});
