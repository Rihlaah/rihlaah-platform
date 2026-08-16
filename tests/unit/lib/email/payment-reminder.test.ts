import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailBranding } from '@/emails/EmailLayout';

// TC-EMAIL-02: calculateTimeUntilTrip()/calculateDaysDifference() are private to
// src/lib/email/payment-reminder.ts (not exported). Exercised indirectly through the exported
// sendBrandedPaymentReminder() by inspecting the subject line it builds — same approach used for
// the private validateTripLimitReduction() in subscription-plan-service.test.ts, so no
// behavior-preserving export/refactor was needed to make this testable.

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
