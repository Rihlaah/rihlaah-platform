import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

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

const renderText = async (deadline?: string) =>
  (await render(<PaymentReminderEmail {...baseProps} deadline={deadline} />)).replace(
    /<[^>]+>/g,
    '',
  );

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

  it('keeps the 48 uur default when no deadline is passed', async () => {
    expect(await renderText()).toContain('uiterlijk binnen 48 uur, te voldoen.');
  });
});
