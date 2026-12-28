import { describe, expect, it } from 'vitest';

import { paymentReceiptSubject } from '@/lib/email/payment-email-subjects';
import { formatPaymentMethod, PaymentReceiptEmail } from '@/emails/PaymentReceiptEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the payment receipt in English and Arabic. Dutch is pinned by
// dutch-golden.test.ts.

const props = {
  customerName: 'Ahmed Al-Hassan',
  bookingNumber: 'RIH-2026-0042',
  tripName: 'Umrah 2027',
  paymentAmount: 500,
  paymentMethod: 'ideal',
  totalAmount: 2350.75,
  paidAmount: 500,
  outstandingAmount: 1850.75,
  branding: TEST_BRANDING,
};

describe('PaymentReceiptEmail', () => {
  it('is written in English', async () => {
    const language = await languageFor('en');
    const html = await renderMail(<PaymentReceiptEmail {...props} language={language} />);
    const text = visibleText(html);

    expect(paymentReceiptSubject('RIH-2026-0042', language)).toBe(
      'Payment received for booking RIH-2026-0042',
    );
    expect(text).toContain(
      'We have received your payment of €500.00 for booking RIH-2026-0042 (Umrah 2027).',
    );
    expect(text).toContain('Payment method: iDEAL');
    expect(text).toContain('Total booking amount');
    expect(text).toContain('€2,350.75');
    expect(text).toContain('There is still an amount of €1,850.75 open.');
  });

  it('is written in Arabic, right-to-left, with numbers kept left-to-right', async () => {
    const language = await languageFor('ar');
    const html = await renderMail(<PaymentReceiptEmail {...props} language={language} />);
    const text = visibleText(html);

    expect(paymentReceiptSubject('RIH-2026-0042', language)).toBe(
      'تم استلام الدفع للحجز RIH-2026-0042',
    );
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('تفاصيل الدفع');
    expect(text).toContain('المتبقي للدفع');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('RIH-2026-0042');
    expect(isolated.some((value) => value.includes('2,350.75'))).toBe(true);
    expect(isolated).toContain('info@alnoor.test');
  });

  it('shows the zero balance and the paid-in-full line when nothing is left', async () => {
    const language = await languageFor('en');
    const html = await renderMail(
      <PaymentReceiptEmail {...props} outstandingAmount={0} language={language} />,
    );
    const text = visibleText(html);

    expect(text).toContain('€0.00');
    expect(text).toContain('✓ Everything paid');
    expect(text).not.toContain('There is still an amount');
  });

  it('labels the payment method in the language of the recipient', async () => {
    expect(formatPaymentMethod('cash', await languageFor('en'))).toBe('Cash');
    expect(formatPaymentMethod('cash', await languageFor('ar'))).toBe('نقدا');
    expect(formatPaymentMethod('payment_link')).toBe('Betaallink');
  });
});
