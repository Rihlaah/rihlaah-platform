import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.fn();
const logMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: logMock,
}));

vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const branding = {
  logoUrl: '',
  headerBackgroundColor: '#000000',
  buttonColor: '#FACC15',
  companyName: 'Test Reizen',
  companyEmail: 'info@example.test',
  companyPhone: '',
};

beforeEach(() => {
  sendMock.mockReset();
  logMock.mockReset();
  sendMock.mockResolvedValue({ data: { id: 'm1' }, error: null });
});

describe('sendBrandedBookingAmendmentEmail', () => {
  it('sends the subject and attachments, and logs the mail as booking_amendment', async () => {
    const { sendBrandedBookingAmendmentEmail } = await import('@/lib/email/booking-amendment');
    const content = Buffer.from('%PDF-1.3');

    const result = await sendBrandedBookingAmendmentEmail({
      to: 'yassin@test.nl',
      customerName: 'Yassin',
      bookingId: 'b-1',
      bookingNumber: 'RIH-7',
      diff: { tripChange: null, rows: [], total: { from: 1, to: 2 } },
      money: null,
      completion: null,
      attachments: [{ filename: 'factuur-1.pdf', content }],
      branding,
      organizationId: 'org-1',
    });

    expect(result.success).toBe(true);
    expect(sendMock.mock.calls[0]?.[0]).toMatchObject({
      to: ['yassin@test.nl'],
      subject: 'Je boeking RIH-7 is gewijzigd',
      attachments: [{ filename: 'factuur-1.pdf', content }],
    });
    expect(logMock).toHaveBeenCalledWith({
      bookingId: 'b-1',
      bookingNumber: 'RIH-7',
      email: 'yassin@test.nl',
      subject: 'Je boeking RIH-7 is gewijzigd',
      category: 'booking_amendment',
      organizationId: 'org-1',
      locale: 'nl',
    });
  });

  it('does not log when Resend reports an error', async () => {
    sendMock.mockResolvedValue({ data: null, error: { message: 'bad' } });
    const { sendBrandedBookingAmendmentEmail } = await import('@/lib/email/booking-amendment');

    await sendBrandedBookingAmendmentEmail({
      to: 'yassin@test.nl',
      customerName: 'Yassin',
      bookingId: 'b-1',
      bookingNumber: 'RIH-7',
      diff: { tripChange: null, rows: [], total: { from: 1, to: 2 } },
      money: null,
      completion: null,
      attachments: [],
      branding,
    });

    expect(logMock).not.toHaveBeenCalled();
  });
});

describe('sendBrandedRefundNoticeEmail', () => {
  it('logs the mail as refund_notice', async () => {
    const { sendBrandedRefundNoticeEmail } = await import('@/lib/email/refund-notice');

    await sendBrandedRefundNoticeEmail({
      to: 'fatima@test.nl',
      customerName: 'Fatima',
      bookingId: 'b-2',
      bookingNumber: 'RIH-9',
      onlineAmount: 150,
      cashAmount: 50,
      branding,
      organizationId: 'org-1',
    });

    expect(logMock).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: 'b-2', category: 'refund_notice' }),
    );
  });
});
