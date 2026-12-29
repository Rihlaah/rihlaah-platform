import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const sendBrandedPaymentReceiptMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email', () => ({ sendBrandedPaymentReceipt: sendBrandedPaymentReceiptMock }));
vi.mock('@/lib/email/client', () => ({ logEmailToDB: logEmailToDBMock }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ success: true, branding: {} }),
}));

const BOOKING = { id: 'bk-1', booking_number: 'BK-2026-001', total_amount: 100, trip: null };
const BOOKER = { email: 'booker@example.com', first_name: 'Anass', last_name: 'Rihl' };

vi.mock('@/lib/supabase/admin', () => {
  const tables: Record<string, unknown> = { bookings: BOOKING, booking_pilgrims: BOOKER };
  return {
    getSupabaseAdmin: () => ({
      from: (table: string) => {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          in: () => Promise.resolve({ data: [{ amount: 100, stripe_status: 'paid' }] }),
          single: async () => ({ data: tables[table], error: null }),
        };
        return chain;
      },
    }),
  };
});

const { sendPaymentReceipt } =
  await import('@/lib/services/internal/internal-payment-receipt-service');

beforeEach(() => {
  sendBrandedPaymentReceiptMock.mockReset().mockResolvedValue({ success: true });
  logEmailToDBMock.mockReset().mockResolvedValue(undefined);
});

describe('sendPaymentReceipt mail log (card #456)', () => {
  it('logs the real subject and the organization of the booking', async () => {
    await sendPaymentReceipt({
      bookingId: 'bk-1',
      paymentAmount: 100,
      paymentMethod: 'ideal',
      organizationId: 'org-1',
    });

    expect(logEmailToDBMock).toHaveBeenCalledWith({
      bookingId: 'bk-1',
      organizationId: 'org-1',
      email: 'booker@example.com',
      subject: 'Betaling ontvangen voor boeking BK-2026-001',
      category: 'payment_receipt',
    });
  });
});

describe('sendPaymentReceipt mail log language (card #703)', () => {
  it('logs the subject and language the sender wrote the mail in', async () => {
    sendBrandedPaymentReceiptMock.mockResolvedValue({
      success: true,
      subject: 'تم استلام الدفع للحجز BK-2026-001',
      locale: 'ar',
    });

    await sendPaymentReceipt({
      bookingId: 'bk-1',
      paymentAmount: 100,
      paymentMethod: 'ideal',
      organizationId: 'org-1',
    });

    expect(logEmailToDBMock).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'تم استلام الدفع للحجز BK-2026-001',
        locale: 'ar',
      }),
    );
  });

  it('asks the sender for the language of the booker in this organisation', async () => {
    await sendPaymentReceipt({
      bookingId: 'bk-1',
      paymentAmount: 100,
      paymentMethod: 'ideal',
      organizationId: 'org-1',
    });

    expect(sendBrandedPaymentReceiptMock).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1', to: 'booker@example.com' }),
    );
  });
});
