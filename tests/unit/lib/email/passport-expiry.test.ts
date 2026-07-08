import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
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
  pilgrimName: 'Ahmed Al-Hassan',
  tripName: 'Umrah 2026',
  passportExpiryDate: '1 oktober 2026',
  requiredExpiryDate: '1 mei 2027',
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

describe('sendBrandedPassportExpiryAlert', () => {
  it('sends a branded email with the expected subject and logs it to mail_logs', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-1' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert(baseParams);

    expect(resendSendMock).toHaveBeenCalledTimes(1);
    const call = resendSendMock.mock.calls[0]![0];
    expect(call.to).toEqual(['pilgrim@example.test']);
    expect(call.from).toBe('Test Org <bookings@mail.rihlaah.com>');
    expect(call.replyTo).toBe('org@example.test');
    expect(call.subject).toBe('Actie vereist: paspoort verloopt te vroeg voor Umrah 2026');
    expect(call.react).toBeDefined();

    expect(logEmailToDBMock).toHaveBeenCalledWith({
      email: 'pilgrim@example.test',
      subject: 'Actie vereist: paspoort verloopt te vroeg voor Umrah 2026',
      category: 'passport_expiry_alert',
      bookingId: 'b-1',
      organizationId: 'o-1',
    });
  });

  it('does not log to DB when Resend returns an error and does not throw', async () => {
    resendSendMock.mockResolvedValue({
      data: null,
      error: { name: 'rate_limit', message: 'slow down' },
    });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(sendBrandedPassportExpiryAlert(baseParams)).resolves.toBeUndefined();

    expect(resendSendMock).toHaveBeenCalledTimes(1);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('catches transport exceptions and does not throw', async () => {
    resendSendMock.mockRejectedValue(new Error('boom'));

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(sendBrandedPassportExpiryAlert(baseParams)).resolves.toBeUndefined();
    expect(logEmailToDBMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
