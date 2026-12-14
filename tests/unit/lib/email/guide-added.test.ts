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

const params = {
  to: 'guide@test.nl',
  firstName: 'Ahmed',
  organizationName: 'Org BV',
  branding,
  organizationId: 'org-test-id',
};

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
});

describe('sendBrandedGuideAddedEmail', () => {
  it('logs the mail in mail_logs after a successful send', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'email-id' }, error: null });

    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    const result = await sendBrandedGuideAddedEmail(params);

    expect(result.success).toBe(true);
    expect(logEmailToDBMock).toHaveBeenCalledWith({
      email: 'guide@test.nl',
      subject: 'Je bent toegevoegd als begeleider bij Org BV',
      category: 'guide_added',
      organizationId: 'org-test-id',
      locale: 'nl',
    });
  });

  it('does not log when Resend returns an error envelope', async () => {
    resendSendMock.mockResolvedValue({ data: null, error: { message: 'rejected' } });

    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    const result = await sendBrandedGuideAddedEmail(params);

    expect(result.success).toBe(false);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
  });

  it('does not log when Resend throws', async () => {
    resendSendMock.mockRejectedValue(new Error('network error'));

    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    const result = await sendBrandedGuideAddedEmail(params);

    expect(result.success).toBe(false);
    expect(logEmailToDBMock).not.toHaveBeenCalled();
  });
});
