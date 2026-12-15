import { describe, expect, it } from 'vitest';

import { paymentFailedSubject } from '@/lib/email/payment-email-subjects';
import { PaymentFailedEmail } from '@/emails/PaymentFailedEmail';
import { PaymentLinkEmail, paymentLinkSubject } from '@/emails/PaymentLinkEmail';
import { RefundNoticeEmail, refundNoticeSubject } from '@/emails/RefundNoticeEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the payment failed, payment link and refund mails in English and
// Arabic. Dutch is pinned by dutch-golden.test.ts.

const common = { customerName: 'Ahmed Al-Hassan', bookingNumber: 'RIH-2026-0042' };

describe('PaymentFailedEmail', () => {
  const props = { ...common, tripName: 'Umrah 2027', retryLink: 'https://x.test/r' };

  it('is written in English', async () => {
    const language = await languageFor('en');
    const html = await renderMail(
      <PaymentFailedEmail {...props} branding={TEST_BRANDING} language={language} />,
    );
    const text = visibleText(html);

    expect(paymentFailedSubject('RIH-2026-0042', language)).toBe(
      'Payment failed for booking RIH-2026-0042',
    );
    expect(html).toContain('lang="en"');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain(
      'The payment for booking RIH-2026-0042 — trip Umrah 2027 did not go through. Your booking is still open.',
    );
    expect(text).toContain('Pay again');
  });

  it('is written in Arabic, right-to-left, with the booking number kept left-to-right', async () => {
    const language = await languageFor('ar');
    const html = await renderMail(
      <PaymentFailedEmail {...props} branding={TEST_BRANDING} language={language} />,
    );
    const text = visibleText(html);

    expect(paymentFailedSubject('RIH-2026-0042', language)).toBe(
      'تعذر إتمام الدفع للحجز RIH-2026-0042',
    );
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Ahmed Al-Hassan،');
    expect(text).toContain('إعادة الدفع');
    expect(leftToRightValues(html)).toContain('RIH-2026-0042');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
  });
});

describe('PaymentLinkEmail', () => {
  const props = {
    ...common,
    tripName: 'Umrah 2027',
    paymentLink: 'https://x.test/pay',
  };

  it('is written in English with the amount as given', async () => {
    const language = await languageFor('en');
    const html = await renderMail(
      <PaymentLinkEmail {...props} amount="€450.00" branding={TEST_BRANDING} language={language} />,
    );
    const text = visibleText(html);

    expect(paymentLinkSubject('Umrah 2027', language)).toBe(
      'Payment link for your Umrah 2027 trip',
    );
    expect(text).toContain('Here is a payment link for booking RIH-2026-0042 — trip Umrah 2027.');
    expect(text).toContain('Amount to pay');
    expect(text).toContain('€450.00');
    expect(text).toContain('Trip: Umrah 2027');
    expect(text).toContain('Pay now');
  });

  it('is written in Arabic with the amount and booking number kept left-to-right', async () => {
    const language = await languageFor('ar');
    const html = await renderMail(
      <PaymentLinkEmail
        {...props}
        amount="450.00 €"
        branding={TEST_BRANDING}
        language={language}
      />,
    );
    const text = visibleText(html);

    expect(paymentLinkSubject('Umrah 2027', language)).toBe('رابط الدفع لرحلتك Umrah 2027');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('المبلغ المطلوب');
    expect(text).toContain('ادفع الآن');
    expect(leftToRightValues(html)).toEqual(expect.arrayContaining(['RIH-2026-0042', '450.00 €']));
  });
});

describe('RefundNoticeEmail', () => {
  const props = { ...common, onlineAmount: 1250.5, cashAmount: 300 };

  it('is written in English with formatted amounts', async () => {
    const language = await languageFor('en');
    const html = await renderMail(
      <RefundNoticeEmail {...props} branding={TEST_BRANDING} language={language} />,
    );
    const text = visibleText(html);

    expect(refundNoticeSubject('RIH-2026-0042', language)).toBe(
      'Refund for your booking RIH-2026-0042',
    );
    expect(text).toContain('The refund of €1,250.50 has been started.');
    expect(text).toContain(
      '€300.00 will be refunded in cash or by bank transfer by Reizen Al Noor.',
    );
  });

  it('is written in Arabic with Western digits and amounts kept left-to-right', async () => {
    const language = await languageFor('ar');
    const html = await renderMail(
      <RefundNoticeEmail {...props} branding={TEST_BRANDING} language={language} />,
    );
    const text = visibleText(html);

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('استرداد المبلغ');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(leftToRightValues(html).some((value) => value.includes('1,250.50'))).toBe(true);
    expect(leftToRightValues(html).some((value) => value.includes('300.00'))).toBe(true);
  });

  it('leaves out the sentence of an amount that is zero', async () => {
    const language = await languageFor('en');
    const html = await renderMail(
      <RefundNoticeEmail {...props} cashAmount={0} branding={TEST_BRANDING} language={language} />,
    );

    expect(visibleText(html)).not.toContain('in cash');
  });
});
