import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { emailLanguageFor } from '@/lib/email/email-language';
import { formatPaymentDeadline } from '@/lib/email/payment-deadline';
import { PaymentReminderEmail } from '@/emails/PaymentReminderEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

const baseProps = {
  customerName: 'Ahmed',
  bookingNumber: 'B-1',
  tripName: 'Umrah 2026',
  startDate: '1 januari 2027',
  startDateIso: '2027-01-01',
  outstandingBalance: '€ 100,00',
  branding,
};

const renderText = async (deadline?: string, paymentLink?: string) =>
  (
    await render(
      <PaymentReminderEmail {...baseProps} deadline={deadline} paymentLink={paymentLink} />,
    )
  ).replace(/<[^>]+>/g, '');

describe('PaymentReminderEmail deadline text', () => {
  it('shows "3 weken" in the sentence', async () => {
    const text = await renderText(formatPaymentDeadline(3, 'weken'));
    expect(text).toContain('uiterlijk binnen 3 weken, te voldoen.');
  });

  it('shows "1 week" for the preset and the custom choice', async () => {
    const text = await renderText(formatPaymentDeadline(1, 'weken'));
    expect(text).toContain('uiterlijk binnen 1 week, te voldoen.');
  });

  it('keeps the existing presets unchanged', async () => {
    expect(await renderText('72 uur')).toContain('uiterlijk binnen 72 uur, te voldoen.');
  });

  it('asks to pay as soon as possible, without a term, when no deadline is passed', async () => {
    const text = await renderText();
    expect(text).toContain('Gelieve dit bedrag zo spoedig mogelijk te voldoen.');
    expect(text).not.toContain('48 uur');
    expect(text).not.toContain('uiterlijk binnen');
  });
});

describe('PaymentReminderEmail payment button', () => {
  it('shows the "Betaal nu" button when there is a payment link', async () => {
    const text = await renderText(undefined, 'https://app.test/pay/p-1');
    expect(text).toContain('Betaal nu');
    expect(text).toContain('Klik op de knop hieronder om direct te betalen.');
  });

  it('shows the contact text and no button without a payment link', async () => {
    const text = await renderText();
    expect(text).not.toContain('Betaal nu');
    expect(text).toContain('Neem contact met ons op om de betaling in orde te maken.');
  });
});

describe('PaymentReminderEmail in Arabic (card #703)', () => {
  it('writes the reminder in Arabic with names and codes as they are', async () => {
    const language = await emailLanguageFor('ar');
    const html = await render(
      <PaymentReminderEmail
        {...baseProps}
        language={language}
        startDate="1 يناير 2027"
        deadline="48 ساعة"
        paymentLink="https://app.test/pay/p-1"
      />,
    );
    const text = html.replace(/<[^>]+>/g, '');

    expect(html).toContain('lang="ar"');
    expect(text).toContain('مرحبا Ahmed،');
    expect(text).toContain('ادفع الآن');
    expect(text).toContain('تاريخ المغادرة: 1 يناير 2027');
    expect(text).toContain('وخلال 48 ساعة على الأكثر.');
    expect(html).toMatch(/<span[^>]*dir="ltr"[^>]*>B-1<\/span>/);
    expect(html).toMatch(/<span[^>]*dir="ltr"[^>]*>info@test.nl<\/span>/);
  });
});
