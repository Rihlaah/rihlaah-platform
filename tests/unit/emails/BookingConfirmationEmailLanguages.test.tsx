import { describe, expect, it } from 'vitest';

import BookingConfirmationEmail, {
  type BookingConfirmationEmailProps,
  bookingConfirmationSubject,
} from '@/emails/BookingConfirmationEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the booking confirmation in English and Arabic. Dutch is pinned
// by dutch-golden.test.ts.

const props: BookingConfirmationEmailProps = {
  customerName: 'Ahmed Al-Hassan',
  bookingNumber: 'RIH-2026-0042',
  tripName: 'Umrah 2027',
  startDate: 'January 5, 2027',
  endDate: 'January 19, 2027',
  lines: [
    { description: 'Basis - Tweepersoonskamer', quantity: 2, unitPrice: 1000, total: 2000 },
    {
      description: 'Korting: ZOMER',
      quantity: 1,
      unitPrice: -150,
      total: -150,
      kind: 'discount',
      reference: 'ZOMER',
    },
  ],
  totalAmount: 1850,
  totalPaid: 500,
  outstandingBalance: 1350,
  portalLink: 'https://app.rihlaah.test/booking/complete-profile?token=abc',
  branding: TEST_BRANDING,
};

async function renderIn(
  locale: 'en' | 'ar',
  overrides: Partial<BookingConfirmationEmailProps> = {},
) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <BookingConfirmationEmail {...props} {...overrides} language={language} />,
  );
  return { html, text: visibleText(html), language };
}

describe('BookingConfirmationEmail in English', () => {
  it('is written in English with English amounts', async () => {
    const { text, language } = await renderIn('en');

    expect(bookingConfirmationSubject('Umrah 2027', 'RIH-2026-0042', language)).toBe(
      'Booking confirmed: Umrah 2027 (RIH-2026-0042)',
    );
    expect(text).toContain('Congratulations! Your booking for Umrah 2027 is confirmed.');
    expect(text).toContain('€1,850.00');
    expect(text).toContain('Still to pay');
    expect(text).toContain('Make payments');
  });

  it('names the fixed lines in English and keeps typed labels as typed', async () => {
    const { text } = await renderIn('en');

    expect(text).toContain('Discount: ZOMER');
    expect(text).toContain('Basis - Tweepersoonskamer');
  });

  it('writes the office payment notice with a deposit and without', async () => {
    const withDeposit = await renderIn('en', {
      isCashPayment: true,
      officeDeposit: { percentage: 12.5, amount: 231.25 },
    });
    const withoutDeposit = await renderIn('en', { isCashPayment: true });

    expect(withDeposit.text).toContain('deposit of 12.5% (€231.25)');
    expect(withoutDeposit.text).toContain(
      'receive the deposit at our office within 3 working days',
    );
    expect(withoutDeposit.text).not.toContain('12.5%');
  });
});

describe('BookingConfirmationEmail in Arabic', () => {
  it('is right-to-left with Western digits and isolated values', async () => {
    const { html, text, language } = await renderIn('ar');

    expect(bookingConfirmationSubject('Umrah 2027', 'RIH-2026-0042', language)).toBe(
      'تأكيد الحجز: Umrah 2027 (RIH-2026-0042)',
    );
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('تهانينا!');
    expect(text).toContain('ملخص الحجز');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('RIH-2026-0042');
    expect(isolated.some((value) => value.includes('1,850.00'))).toBe(true);
  });

  it('names the discount and the travellers line in Arabic', async () => {
    const { text } = await renderIn('ar', {
      lines: [
        {
          description: 'Umrah 2027 - Reizigers',
          quantity: 3,
          kind: 'travellers',
          reference: 'Umrah 2027',
        },
        { description: 'Extra', quantity: 1, kind: 'unnamedExtra' },
      ],
    });

    expect(text).toContain('Umrah 2027 - المسافرون');
    expect(text).toContain('إضافة');
  });
});
