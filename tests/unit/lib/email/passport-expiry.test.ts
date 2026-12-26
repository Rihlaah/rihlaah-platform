import { render } from '@react-email/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
}));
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
    expect(call.from).toBe('Test Org <notifications@mail.rihlaah.com>');
    expect(call.replyTo).toBe('org@example.test');
    expect(call.subject).toBe('Actie vereist: paspoort verloopt te vroeg voor Umrah 2026');
    expect(call.react).toBeDefined();
    const html = await render(call.react);
    expect(html).toContain('geldig</strong> is na vertrek.');
    expect(html).not.toContain('na terugkomst');

    expect(logEmailToDBMock).toHaveBeenCalledWith({
      email: 'pilgrim@example.test',
      subject: 'Actie vereist: paspoort verloopt te vroeg voor Umrah 2026',
      category: 'passport_expiry_alert',
      bookingId: 'b-1',
      organizationId: 'o-1',
      locale: 'nl',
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
    consoleSpy.mockRestore();
  });

  it('catches transport exceptions and does not throw', async () => {
    resendSendMock.mockRejectedValue(new Error('boom'));

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(sendBrandedPassportExpiryAlert(baseParams)).resolves.toBeUndefined();
    expect(logEmailToDBMock).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('does not render the self-service update link when updateLink is not provided', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-2' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert(baseParams);

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Actie vereist: paspoort verloopt te vroeg voor Umrah 2026');
    expect(logEmailToDBMock).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'passport_expiry_alert' }),
    );

    const html = await render(call.react);
    expect(html).not.toContain('Paspoortgegevens bijwerken');
    expect(html).toContain('Zodra u een nieuw paspoort heeft');
  });

  it('renders the update link button and expiry note when updateLink is provided', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-3' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert({
      ...baseParams,
      updateLink: 'https://app.rihlaah.com/passport-update/token-abc',
      linkExpiresText: 'over 2 dagen',
    });

    const call = resendSendMock.mock.calls[0]![0];
    const html = await render(call.react);
    expect(html).toContain('https://app.rihlaah.com/passport-update/token-abc');
    expect(html).toContain('Paspoortgegevens bijwerken');
    expect(html).toContain('De link verloopt');
    expect(html).toContain('over 2 dagen');
  });

  it('uses the reminder subject and category when variant is reminder', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-4' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert({ ...baseParams, variant: 'reminder' });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Herinnering: werk uw paspoortgegevens bij voor Umrah 2026');
    expect(logEmailToDBMock).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Herinnering: werk uw paspoortgegevens bij voor Umrah 2026',
        category: 'passport_update_reminder',
      }),
    );

    const html = await render(call.react);
    expect(html).toContain('Herinnering: paspoort bijwerken');
  });

  it('addresses the main booker about the dependent when mainBookerName is set', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-5' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert({
      ...baseParams,
      to: 'booker@example.test',
      pilgrimName: 'Aisha Junior',
      mainBookerName: 'Bilal Booker',
      updateLink: 'https://app.rihlaah.com/pelgrim/update-passport?token=abc',
    });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.to).toEqual(['booker@example.test']);
    expect(call.subject).toBe(
      'Actie vereist: paspoort van Aisha Junior verloopt te vroeg voor Umrah 2026',
    );
    const html = (await render(call.react)).replaceAll('<!-- -->', '');
    expect(html).toContain('Beste Bilal Booker,');
    expect(html).toContain('het paspoort van Aisha Junior');
    expect(html).toContain('Heeft Aisha Junior al een nieuw paspoort?');
    expect(html).toContain('paspoortgegevens van Aisha Junior');
    expect(html).toContain('1 oktober 2026');
    expect(html).not.toContain('Beste Aisha Junior');
  });

  it('names the dependent in the reminder subject', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'msg-6' }, error: null });

    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    await sendBrandedPassportExpiryAlert({
      ...baseParams,
      pilgrimName: 'Aisha Junior',
      mainBookerName: 'Bilal Booker',
      variant: 'reminder',
    });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe(
      'Herinnering: werk de paspoortgegevens van Aisha Junior bij voor Umrah 2026',
    );
  });
});
