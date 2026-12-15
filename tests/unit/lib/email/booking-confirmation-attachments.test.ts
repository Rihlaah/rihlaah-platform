import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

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

const baseParams = {
  to: 'pilgrim@example.test',
  customerName: 'Ahmed',
  bookingNumber: 'BK-1',
  tripName: 'Umrah',
  startDate: '1 juni 2026',
  endDate: '15 juni 2026',
  lines: [],
  totalAmount: 1000,
  portalLink: 'https://preview.test/portal',
  branding,
  organizationId: 'o-1',
};

async function sentPayload(params: Record<string, unknown>) {
  const { sendBrandedBookingConfirmation } = await import('@/lib/email/booking-confirmation');
  await sendBrandedBookingConfirmation({ ...baseParams, ...params });
  return resendSendMock.mock.calls[0][0];
}

beforeEach(() => {
  resendSendMock.mockReset().mockResolvedValue({ data: { id: 'msg-1' }, error: null });
  logEmailToDBMock.mockReset();
});

describe('sendBrandedBookingConfirmation attachments', () => {
  it('passes the attachments to Resend', async () => {
    const attachment = {
      filename: 'Reisgids.pdf',
      content: Buffer.from('%PDF-1.7'),
      contentType: 'application/pdf',
    };

    const payload = await sentPayload({ attachments: [attachment] });

    expect(payload.attachments).toEqual([attachment]);
  });

  it('sends no attachments field when there are none', async () => {
    const payload = await sentPayload({});

    expect(payload).not.toHaveProperty('attachments');
  });
});
