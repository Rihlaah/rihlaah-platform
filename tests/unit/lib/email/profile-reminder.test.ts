import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

// TC-EMAIL-03: determineProfileReminderSubject() is private to
// src/lib/email/profile-reminder.ts (not exported). Exercised indirectly through the exported
// sendBrandedProfileReminder() by inspecting the subject line it sends — no export/refactor
// needed, same approach as payment-reminder.test.ts.

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
}));
// Card #703: the sender asks the recipient's language. Without this mock it
// builds a real Supabase client (CI sets placeholder env vars) and waits for a
// network answer that never comes, so every test would hit the 5 s timeout.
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

const URGENT_HOURS = 12;
const WARNING_HOURS = 36;
const STANDARD_HOURS = 72;
const URGENT_THRESHOLD_BOUNDARY_HOURS = 24;
const WARNING_THRESHOLD_BOUNDARY_HOURS = 48;

function buildParams(expiresInHours: number) {
  return {
    to: 'pilgrim@example.test',
    customerName: 'Ahmed Al-Hassan',
    bookingNumber: 'BK-001',
    completionLink: 'https://app.rihlaah.com/profiel?token=abc',
    expiresInHours,
    branding,
    organizationId: 'org-1',
  };
}

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
  resendSendMock.mockResolvedValue({ data: { id: 'msg-1' }, error: null });
});

describe('TC-EMAIL-03: sendBrandedProfileReminder subject selection', () => {
  it('uses the urgent subject when expiresInHours < 24', async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');

    await sendBrandedProfileReminder(buildParams(URGENT_HOURS));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toContain('Urgent');
  });

  it('uses the warning subject when 24 <= expiresInHours < 48', async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');

    await sendBrandedProfileReminder(buildParams(WARNING_HOURS));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toContain('2 dagen');
  });

  it('uses the standard subject with the booking number when expiresInHours >= 48', async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');

    await sendBrandedProfileReminder(buildParams(STANDARD_HOURS));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toContain('BK-001');
    expect(call.subject).not.toContain('Urgent');
  });

  it('treats the 24h boundary as warning, not urgent', async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');

    await sendBrandedProfileReminder(buildParams(URGENT_THRESHOLD_BOUNDARY_HOURS));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toContain('2 dagen');
  });

  it('treats the 48h boundary as standard, not warning', async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');

    await sendBrandedProfileReminder(buildParams(WARNING_THRESHOLD_BOUNDARY_HOURS));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toContain('BK-001');
    expect(call.subject).not.toContain('2 dagen');
  });
});
