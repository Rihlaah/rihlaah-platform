import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import BookingCancellationEmail, { type RefundDetails } from '@/emails/BookingCancellationEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: 'https://example.test/logo.png',
  headerBackgroundColor: '#000000',
  buttonColor: '#FACC15',
  companyName: 'Test Reizen',
  companyEmail: 'info@example.test',
  companyPhone: '',
};

const SETTLED_ONLINE_SENTENCE = 'is teruggestort op uw rekening';
const PENDING_ONLINE_SENTENCE = 'is aangevraagd bij de betaalprovider en';
const MIXED_ONLINE_SENTENCE = 'wordt teruggestort op uw rekening (binnen enkele';
const CASH_ONLY_SENTENCE = 'Omdat u contant';
const CASH_PICKUP_SENTENCE = 'dient contant te worden opgehaald';

async function renderEmailText(refundDetails: RefundDetails): Promise<string> {
  const html = await render(
    <BookingCancellationEmail
      customerName="Fatima Test"
      bookingNumber="RIH-2026-0001"
      refundDetails={refundDetails}
      branding={branding}
    />,
  );
  return html.replace(/<!-- -->/g, '').replace(/\s+/g, ' ');
}

describe('BookingCancellationEmail', () => {
  it('says no refund applies when nothing is refunded', async () => {
    const text = await renderEmailText({ total: 0, stripe: 0, cash: 0 });

    expect(text).toContain('Er is geen terugbetaling van toepassing voor deze annulering.');
    expect(text).toContain('RIH-2026-0001');
  });

  it('confirms a settled online refund', async () => {
    const text = await renderEmailText({ total: 120, stripe: 120, cash: 0 });

    expect(text).toContain(SETTLED_ONLINE_SENTENCE);
    expect(text).toContain('€ 120,00');
    expect(text).not.toContain(PENDING_ONLINE_SENTENCE);
  });

  it('announces a pending online refund as requested at the provider', async () => {
    const text = await renderEmailText({ total: 120, stripe: 120, cash: 0, pending: true });

    expect(text).toContain(PENDING_ONLINE_SENTENCE);
    expect(text).toContain('wordt binnen enkele werkdagen op uw rekening bijgeschreven.');
    expect(text).not.toContain(SETTLED_ONLINE_SENTENCE);
  });

  it('asks the customer to collect a cash-only refund', async () => {
    const text = await renderEmailText({ total: 80, stripe: 0, cash: 80, pending: true });

    expect(text).toContain(CASH_ONLY_SENTENCE);
    expect(text).not.toContain(PENDING_ONLINE_SENTENCE);
  });

  it('splits a mixed refund into an online and a cash line', async () => {
    const text = await renderEmailText({ total: 200, stripe: 150, cash: 50 });

    expect(text).toContain('Er vindt een terugbetaling plaats van in totaal');
    expect(text).toContain(MIXED_ONLINE_SENTENCE);
    expect(text).toContain(CASH_PICKUP_SENTENCE);
    expect(text).not.toContain(PENDING_ONLINE_SENTENCE);
  });

  it('marks the online part of a mixed refund as pending when requested', async () => {
    const text = await renderEmailText({ total: 200, stripe: 150, cash: 50, pending: true });

    expect(text).toContain(PENDING_ONLINE_SENTENCE);
    expect(text).toContain(CASH_PICKUP_SENTENCE);
    expect(text).not.toContain(MIXED_ONLINE_SENTENCE);
  });

  it('never names a payment processor', async () => {
    const text = await renderEmailText({ total: 200, stripe: 150, cash: 50, pending: true });

    expect(text).not.toMatch(/stripe|mollie/i);
  });
});
