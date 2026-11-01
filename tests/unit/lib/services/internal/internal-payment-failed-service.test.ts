import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';

const sendBrandedPaymentFailedEmailMock = vi.fn();
const generateCompletionTokenMock = vi.fn();
let storedBooking: Record<string, unknown> | null = null;

vi.mock('@/lib/email', () => ({
  sendBrandedPaymentFailedEmail: sendBrandedPaymentFailedEmailMock,
}));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  generateCompletionToken: generateCompletionTokenMock,
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ success: true, branding: { companyName: 'Org' } }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const row =
        table === 'bookings'
          ? storedBooking
          : { email: 'booker@example.com', first_name: 'Anass', last_name: 'Rihl' };
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: row, error: null }),
      };
      return chain;
    },
  }),
}));

const { sendPaymentFailedMail } =
  await import('@/lib/services/internal/internal-payment-failed-service');

const OPEN_BOOKING = {
  id: 'bk-1',
  booking_number: 'BK-2026-001',
  organization_id: 'org-1',
  booking_status: 'pending',
  payment_status: 'unpaid',
  trip: { trip_name: 'Umrah Juni' },
};
const INPUT = { bookingId: 'bk-1', paymentId: 'pay-1', organizationId: 'org-1' };

beforeEach(() => {
  storedBooking = { ...OPEN_BOOKING };
  sendBrandedPaymentFailedEmailMock.mockReset().mockResolvedValue({ success: true });
  generateCompletionTokenMock.mockReset().mockResolvedValue('tok-1');
});

describe('sendPaymentFailedMail (card #456)', () => {
  it('mails the booker a retry link to the booking retry page', async () => {
    expect(await sendPaymentFailedMail(INPUT)).toBe('sent');
    expect(sendBrandedPaymentFailedEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'booker@example.com',
        customerName: 'Anass Rihl',
        bookingNumber: 'BK-2026-001',
        tripName: 'Umrah Juni',
        retryLink: 'https://app.test/booking/cancel?booking_id=bk-1&token=tok-1',
        bookingId: 'bk-1',
        organizationId: 'org-1',
      }),
    );
  });

  it('uses the booking organization when the webhook sends none', async () => {
    await sendPaymentFailedMail({ ...INPUT, organizationId: null });
    const mail = sendBrandedPaymentFailedEmailMock.mock.calls[0]![0];
    expect(mail.organizationId).toBe('org-1');
  });

  it('refuses a booking of another organization', async () => {
    await expect(sendPaymentFailedMail({ ...INPUT, organizationId: 'org-2' })).rejects.toThrow(
      'Booking not found',
    );
  });

  it('sends nothing for a cancelled booking', async () => {
    storedBooking = { ...OPEN_BOOKING, booking_status: 'cancelled' };
    expect(await sendPaymentFailedMail(INPUT)).toBe('booking_cancelled');
    expect(sendBrandedPaymentFailedEmailMock).not.toHaveBeenCalled();
  });

  it('still mails a failed remainder after a deposit', async () => {
    storedBooking = { ...OPEN_BOOKING, payment_status: 'deposit_paid' };
    expect(await sendPaymentFailedMail(INPUT)).toBe('sent');
  });

  it('sends nothing once the booking is fully paid', async () => {
    storedBooking = { ...OPEN_BOOKING, payment_status: 'paid' };
    expect(await sendPaymentFailedMail(INPUT)).toBe('already_paid');
    expect(sendBrandedPaymentFailedEmailMock).not.toHaveBeenCalled();
  });
});
