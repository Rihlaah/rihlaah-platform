import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  logoUrl: 'https://cdn.rihlaah.com/logo.png',
  headerBackgroundColor: '#1F2937',
  buttonColor: '#F4B201',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

const baseParams = {
  to: 'newpilgrim@test.nl',
  firstName: 'Ahmed',
  tripName: 'Umrah 2026',
  activationLink: 'https://app.rihlaah.com/activate?token=abc',
  branding,
  organizationId: 'org-test-id',
};

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
});

describe('TC-EMAIL-01: sendBrandedActivationEmail', () => {
  it('sends the activation email and logs it under account_activation', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'test-email-id' }, error: null });

    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    const result = await sendBrandedActivationEmail(baseParams);

    expect(result.success).toBe(true);
    expect(resendSendMock).toHaveBeenCalledTimes(1);

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.to).toEqual(['newpilgrim@test.nl']);
    expect(call.from).toBe('Test Reisbureau <notifications@mail.rihlaah.com>');
    expect(call.replyTo).toBe('info@test.nl');
    expect(call.subject).toBe('Activeer je account voor Umrah 2026');

    expect(logEmailToDBMock).toHaveBeenCalledWith({
      email: 'newpilgrim@test.nl',
      subject: 'Activeer je account voor Umrah 2026',
      category: 'account_activation',
      organizationId: 'org-test-id',
      locale: 'nl',
    });
  });

  it('falls back to the generic subject when no trip name is given', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'test-email-id' }, error: null });

    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    await sendBrandedActivationEmail({ ...baseParams, tripName: undefined });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Activeer je Rihlaah account');
  });

  it('forwards trip dates and isOrganizer through to the rendered email', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'test-email-id' }, error: null });

    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    const { render } = await import('@react-email/render');
    await sendBrandedActivationEmail({
      ...baseParams,
      tripStartDate: '12 maart 2026',
      tripEndDate: '22 maart 2026',
      isOrganizer: false,
    });

    const call = resendSendMock.mock.calls[0]![0];
    const html = await render(call.react);

    expect(html).toContain('12 maart 2026');
    expect(html).toContain('22 maart 2026');
    // isOrganizer: false keeps the pilgrim's own organization branding.
    expect(html).toContain(branding.companyName);
  });

  it('does not write to mail_logs when Resend returns an error envelope', async () => {
    resendSendMock.mockResolvedValue({ data: null, error: { message: 'rejected' } });

    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    const result = await sendBrandedActivationEmail(baseParams);

    expect(result.success).toBe(false);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
  });

  it('returns success:false and skips logging when Resend throws', async () => {
    resendSendMock.mockRejectedValue(new Error('network error'));

    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    const result = await sendBrandedActivationEmail(baseParams);

    expect(result.success).toBe(false);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
  });
});
