import { describe, expect, it } from 'vitest';

import {
  BookingCancellationEmail,
  bookingCancellationSubject,
  type RefundDetails,
} from '@/emails/BookingCancellationEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the cancellation in English and Arabic. Dutch is pinned by
// dutch-golden.test.ts.

async function renderIn(locale: 'en' | 'ar', refundDetails: RefundDetails) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <BookingCancellationEmail
      customerName="Ahmed Al-Hassan"
      bookingNumber="RIH-2026-0042"
      refundDetails={refundDetails}
      branding={TEST_BRANDING}
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('BookingCancellationEmail in English', () => {
  it('writes the subject and the cancellation', async () => {
    const { text, language } = await renderIn('en', { total: 0, stripe: 0, cash: 0 });

    expect(bookingCancellationSubject('RIH-2026-0042', language)).toBe(
      'Booking RIH-2026-0042 cancelled',
    );
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Your booking RIH-2026-0042 has been cancelled.');
    expect(text).toContain('No refund applies to this cancellation.');
  });

  it.each([
    [
      'online, done',
      { total: 500, stripe: 500, cash: 0 },
      'The amount of €500.00 has been refunded',
    ],
    [
      'online, pending',
      { total: 500, stripe: 500, cash: 0, pending: true },
      'The amount of €500.00 has been requested from the payment provider',
    ],
    ['cash', { total: 250.5, stripe: 0, cash: 250.5 }, 'A refund of €250.50 will be made.'],
    [
      'mixed',
      { total: 750.5, stripe: 500, cash: 250.5 },
      '• €500.00 will be refunded to your account',
    ],
  ])('writes the %s refund in English', async (_name, refundDetails, expected) => {
    const { text } = await renderIn('en', refundDetails);

    expect(text).toContain(expected);
  });

  it('names the phone number only when the organisation has one', async () => {
    const { text } = await renderIn('en', { total: 0, stripe: 0, cash: 0 });

    expect(text).toContain('info@alnoor.test or call us on +31201234567.');
  });
});

describe('BookingCancellationEmail in Arabic', () => {
  it('is right-to-left with Western digits and isolated values', async () => {
    const { html, text, language } = await renderIn('ar', {
      total: 750.5,
      stripe: 500,
      cash: 250.5,
    });

    expect(bookingCancellationSubject('RIH-2026-0042', language)).toBe(
      'تم إلغاء الحجز RIH-2026-0042',
    );
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Ahmed Al-Hassan،');
    expect(text).toContain('سيتم استرداد مبلغ إجمالي قدره');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('RIH-2026-0042');
    expect(isolated.some((value) => value.includes('750.50'))).toBe(true);
    expect(isolated).toContain('info@alnoor.test');
    expect(isolated).toContain('+31201234567');
  });
});
