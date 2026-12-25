import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
}));

// Card #703: the mail is written in the language of its recipient (Dutch here).
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const branding: EmailBranding = {
  logoUrl: 'https://example.test/logo.png',
  headerBackgroundColor: '#000000',
  buttonColor: '#F4B201',
  companyName: 'Test Org',
  companyEmail: 'org@example.test',
  companyPhone: '+31 6 12345678',
};

const baseParams = {
  to: 'pilgrim@example.test',
  customerName: 'Ahmed Al-Hassan',
  bookingNumber: 'BK-123',
  tripName: 'Umrah 2026',
  amount: '€ 287,00',
  paymentLink: 'https://preview.test/pay/abc',
  branding,
  bookingId: 'b-1',
  organizationId: 'o-1',
};

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('sendBrandedPaymentLinkEmail', () => {
  it('sends a branded email with subject and pay link and logs it to mail_logs', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-99' }, error: null });

    const { sendBrandedPaymentLinkEmail } = await import('@/lib/email/payment-link');
    const result = await sendBrandedPaymentLinkEmail(baseParams);

    expect(result.success).toBe(true);
    expect(resendSendMock).toHaveBeenCalledTimes(1);

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.to).toEqual(['pilgrim@example.test']);
    expect(call.from).toBe('Test Org <notifications@mail.rihlaah.com>');
    expect(call.replyTo).toBe('org@example.test');
    expect(call.subject).toBe('Betaallink voor je Umrah 2026 reis');
    expect(call.react).toBeDefined();

    expect(logEmailToDBMock).toHaveBeenCalledWith({
      bookingId: 'b-1',
      bookingNumber: 'BK-123',
      email: 'pilgrim@example.test',
      subject: 'Betaallink voor je Umrah 2026 reis',
      category: 'payment_link',
      organizationId: 'o-1',
      locale: 'nl',
    });
  });

  it('does not write a mail_logs row when Resend returns an error envelope', async () => {
    resendSendMock.mockResolvedValue({ id: null, error: { name: 'rate_limit', message: 'slow' } });

    const { sendBrandedPaymentLinkEmail } = await import('@/lib/email/payment-link');
    const result = await sendBrandedPaymentLinkEmail(baseParams);

    // Sender still resolves with success:true because the SDK didn't throw,
    // but mail_logs is skipped when the envelope contains a Resend error.
    expect(result.success).toBe(true);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
  });

  it('returns success:false when Resend throws', async () => {
    resendSendMock.mockRejectedValue(new Error('network'));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { sendBrandedPaymentLinkEmail } = await import('@/lib/email/payment-link');
    const result = await sendBrandedPaymentLinkEmail(baseParams);

    expect(result.success).toBe(false);
    expect((result as { error: unknown }).error).toBeInstanceOf(Error);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
