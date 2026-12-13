import { render } from '@react-email/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

// TC-EMAIL-02: calculateTimeUntilTrip()/calculateDaysDifference() are private to
// src/lib/email/payment-reminder.ts (not exported). Exercised indirectly through the exported
// sendBrandedPaymentReminder() by inspecting the subject line it builds, so no
// behavior-preserving export/refactor was needed to make this testable.

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
}));

// Card #703: the reminder is written in the recipient's language.
const recipientLocaleMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: recipientLocaleMock,
}));

const branding: EmailBranding = {
  logoUrl: 'https://example.test/logo.png',
  headerBackgroundColor: '#000000',
  buttonColor: '#F4B201',
  companyName: 'Test Org',
  companyEmail: 'org@example.test',
  companyPhone: '+31 6 12345678',
};

// "Now" is frozen so calculateDaysDifference()'s internal `new Date()` is deterministic.
const FIXED_NOW = new Date('2026-06-06T12:00:00Z');

const TRIP_IN_FIVE_DAYS = 5;
const TRIP_IN_THREE_WEEKS = 21;
const TRIP_TOMORROW = 1;
const TRIP_YESTERDAY = -1;

function daysFromNow(days: number): string {
  const date = new Date(FIXED_NOW);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function buildParams(startDate: string) {
  return {
    to: 'pilgrim@example.test',
    customerName: 'Ahmed Al-Hassan',
    bookingNumber: 'BK-123',
    tripName: 'Umrah 2026',
    startDate,
    outstandingBalance: '€ 287,00',
    branding,
    organizationId: 'org-1',
  };
}

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
  resendSendMock.mockResolvedValue({ data: { id: 'msg-1' }, error: null });
  recipientLocaleMock.mockReset().mockResolvedValue('nl');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('TC-EMAIL-02: sendBrandedPaymentReminder time-until-trip text', () => {
  it('shows days for a trip fewer than 14 days away', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_IN_FIVE_DAYS)));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Betalingsherinnering: Je Umrah 2026 reis over 5 dagen');
  });

  it('shows weeks for a trip 14 or more days away', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_IN_THREE_WEEKS)));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Betalingsherinnering: Je Umrah 2026 reis over 3 weken');
  });

  it('uses the singular "1 dag" for a trip exactly 1 day away', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_TOMORROW)));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Betalingsherinnering: Je Umrah 2026 reis over 1 dag');
  });

  it('shows "binnenkort" for a trip date already in the past', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_YESTERDAY)));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Betalingsherinnering: Je Umrah 2026 reis over binnenkort');
  });
});

describe('sendBrandedPaymentReminder in the recipient language (card #703)', () => {
  const ARABIC_DIGITS = /[\u0660-\u0669]/;

  function paramsWithRawValues() {
    return {
      ...buildParams('5 januari 2027'),
      startDateIso: '2027-01-05',
      outstandingAmount: 287,
      deadline: '48 uur',
      paymentLink: 'https://app.test/pay/p-1',
    };
  }

  it('asks the language of this recipient in this organisation', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_IN_FIVE_DAYS)));

    expect(recipientLocaleMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      email: 'pilgrim@example.test',
    });
    expect(logEmailToDBMock).toHaveBeenCalledWith(expect.objectContaining({ locale: 'nl' }));
  });

  it('writes Arabic right-to-left with Western digits', async () => {
    recipientLocaleMock.mockResolvedValue('ar');
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(buildParams(daysFromNow(TRIP_IN_FIVE_DAYS)));

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('تذكير بالدفع: رحلتك Umrah 2026 بعد 5 أيام');
    const html = await render(call.react);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('Ahmed Al-Hassan');
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(ARABIC_DIGITS);
    expect(logEmailToDBMock).toHaveBeenCalledWith(expect.objectContaining({ locale: 'ar' }));
  });

  it('formats the date, amount and term for an English recipient', async () => {
    recipientLocaleMock.mockResolvedValue('en');
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(paramsWithRawValues());

    const text = (await render(resendSendMock.mock.calls[0]![0].react)).replace(/<[^>]+>/g, '');
    expect(text).toContain('Departure date: 5 January 2027');
    expect(text).toContain('€287.00');
    expect(text).toContain('at the latest within 48 hours.');
    expect(text).toContain('Pay now');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
  });

  it('keeps the Dutch texts the callers formatted', async () => {
    const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');

    await sendBrandedPaymentReminder(paramsWithRawValues());

    const text = (await render(resendSendMock.mock.calls[0]![0].react)).replace(/<[^>]+>/g, '');
    expect(text).toContain('Vertrekdatum: 5 januari 2027');
    expect(text).toContain('€ 287,00');
    expect(text).toContain('uiterlijk binnen 48 uur, te voldoen.');
  });
});
