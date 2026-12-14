import { describe, expect, it } from 'vitest';

import { InvoiceEmail, invoiceSubject } from '@/emails/InvoiceEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the invoice and credit-note mail in English and Arabic. Dutch is
// pinned by dutch-golden.test.ts. The invoice lines are the invoice's own text.

const lines = [
  { description: 'Basis - Tweepersoonskamer', quantity: 2, unitPrice: 1000, total: 2000 },
  { description: 'Visum', quantity: 1, unitPrice: 350.75, total: 350.75 },
];

async function renderIn(locale: 'en' | 'ar', isCreditNote: boolean) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <InvoiceEmail
      customerName="Ahmed Al-Hassan"
      invoiceNumber="F-2026-0042"
      invoiceDate="14 December 2026"
      bookingNumber="RIH-2026-0042"
      lines={lines}
      totalAmount={2350.75}
      isCreditNote={isCreditNote}
      originalInvoiceNumber={isCreditNote ? 'F-2026-0001' : undefined}
      branding={TEST_BRANDING}
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('InvoiceEmail in English', () => {
  it('writes the invoice mail', async () => {
    const { text, language } = await renderIn('en', false);

    expect(
      invoiceSubject({
        invoiceNumber: 'F-2026-0042',
        bookingNumber: 'RIH-2026-0042',
        isCreditNote: false,
        language,
      }),
    ).toBe('Invoice F-2026-0042 for your booking RIH-2026-0042');
    expect(text).toContain('Please find the invoice for your booking attached.');
    expect(text).toContain('Invoice number');
    expect(text).toContain('€2,350.75');
    expect(text).toContain('The VAT margin scheme for travel agents applies to this invoice.');
    expect(text).toContain('Basis - Tweepersoonskamer');
  });

  it('writes the credit note with negative amounts and the original invoice', async () => {
    const { text } = await renderIn('en', true);

    expect(text).toContain('Please find the credit note for your cancellation attached.');
    expect(text).toContain('Original invoice');
    expect(text).toContain('F-2026-0001');
    expect(text).toContain('-€2,350.75');
    expect(text).toContain('applies to this credit note');
  });
});

describe('InvoiceEmail in Arabic', () => {
  it('is right-to-left with the numbers and amounts kept left-to-right', async () => {
    const { html, text, language } = await renderIn('ar', false);

    expect(
      invoiceSubject({
        invoiceNumber: 'F-2026-0042',
        bookingNumber: 'RIH-2026-0042',
        isCreditNote: false,
        language,
      }),
    ).toBe('الفاتورة F-2026-0042 لحجزك RIH-2026-0042');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('نرفق لك الفاتورة الخاصة بحجزك.');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('F-2026-0042');
    expect(isolated).toContain('RIH-2026-0042');
    expect(isolated.some((value) => value.includes('2,350.75'))).toBe(true);
  });

  it('writes the credit note with the Arabic word for it', async () => {
    const { text } = await renderIn('ar', true);

    expect(text).toContain('إشعار دائن');
    expect(text).toContain('الفاتورة الأصلية');
  });
});
