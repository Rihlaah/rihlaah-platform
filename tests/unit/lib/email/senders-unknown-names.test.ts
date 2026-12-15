import { render } from '@react-email/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TEST_BRANDING, visibleText } from '../../emails/golden/mail-test-helpers';

// Card #703: a caller that does not know the customer's or the trip's name
// passes `null`; the language of the mail writes the stand-in. Dutch keeps the
// words the services always sent ("Geachte klant", "Beste klant", "Reis").

const sendMock = vi.hoisted(() => vi.fn());
const localeMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: localeMock,
}));

const common = {
  to: 'ahmed@example.test',
  customerName: null,
  bookingNumber: 'RIH-2026-0042',
  tripName: null,
  branding: TEST_BRANDING,
  bookingId: 'booking-1',
  organizationId: 'org-1',
};

const SENDERS = {
  'payment failed': async () => {
    const { sendBrandedPaymentFailedEmail } = await import('@/lib/email/payment-failed');
    return sendBrandedPaymentFailedEmail({ ...common, retryLink: 'https://app.rihlaah.test/r' });
  },
  'payment link': async () => {
    const { sendBrandedPaymentLinkEmail } = await import('@/lib/email/payment-link');
    return sendBrandedPaymentLinkEmail({
      ...common,
      amount: '€ 450,00',
      paymentLink: 'https://app.rihlaah.test/pay',
    });
  },
  'payment reminder': async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');
    return sendBrandedPaymentReminder({
      ...common,
      startDate: '5 januari 2027',
      outstandingBalance: '€ 450,00',
    });
  },
  'refund notice': async () => {
    const { sendBrandedRefundNoticeEmail } = await import('@/lib/email/refund-notice');
    return sendBrandedRefundNoticeEmail({ ...common, onlineAmount: 100, cashAmount: 0 });
  },
} as const;

async function mailText(send: () => Promise<unknown>) {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  await send();
  const payload = sendMock.mock.calls[0][0] as { subject: string; react: React.ReactElement };
  return { subject: payload.subject, text: visibleText(await render(payload.react)) };
}

beforeEach(() => localeMock.mockReset());

describe.each(Object.entries(SENDERS))('%s mail without a customer name', (_name, send) => {
  it('greets with the Dutch stand-in', async () => {
    localeMock.mockResolvedValue('nl');

    const { text } = await mailText(send);

    expect(text).toMatch(/Beste (Geachte klant|klant),/);
  });

  it('greets with the English stand-in', async () => {
    localeMock.mockResolvedValue('en');

    const { text } = await mailText(send);

    expect(text).toContain('Dear valued customer,');
    expect(text).not.toContain('klant');
  });

  it('greets with the Arabic stand-in', async () => {
    localeMock.mockResolvedValue('ar');

    const { text } = await mailText(send);

    expect(text).toContain('مرحبا عميلنا الكريم،');
  });
});

describe('trip name stand-in in the subject', () => {
  it.each([
    ['nl', 'Reis'],
    ['en', 'Trip'],
    ['ar', 'الرحلة'],
  ])('writes the trip as "%s" -> %s', async (locale, expected) => {
    localeMock.mockResolvedValue(locale);

    const { subject } = await mailText(SENDERS['payment link']);

    expect(subject).toContain(expected);
  });
});

describe('guide added mail without an organisation name', () => {
  const send = async () => {
    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    return sendBrandedGuideAddedEmail({
      to: 'yusuf@example.test',
      firstName: 'Yusuf',
      organizationName: null,
      branding: TEST_BRANDING,
      organizationId: 'org-1',
    });
  };

  it.each([
    ['nl', 'Je bent toegevoegd als begeleider bij de organization'],
    ['en', 'You have been added as a guide at the organisation'],
    ['ar', 'الشركة'],
  ])('writes the stand-in in %s', async (locale, expected) => {
    localeMock.mockResolvedValue(locale);

    const { subject } = await mailText(send);

    expect(subject).toContain(expected);
  });
});
