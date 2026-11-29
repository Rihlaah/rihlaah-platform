import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import BookingConfirmationEmail, {
  type BookingConfirmationEmailProps,
} from '@/emails/BookingConfirmationEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: 'https://example.test/logo.png',
  headerBackgroundColor: '#000000',
  buttonColor: '#FACC15',
  companyName: 'Test Reizen',
  companyEmail: 'info@example.test',
  companyPhone: '',
};

const OLD_TEXT = 'U heeft gekozen voor contante betaling';

function buildProps(
  overrides: Partial<BookingConfirmationEmailProps> = {},
): BookingConfirmationEmailProps {
  return {
    customerName: 'Fatima Test',
    bookingNumber: 'RIH-2026-0001',
    tripName: 'Hajj 2026',
    startDate: '1 juni 2026',
    endDate: '15 juni 2026',
    lines: [{ description: 'Kamer', quantity: 2, unitPrice: 1625, total: 3250 }],
    totalAmount: 3250,
    isCashPayment: true,
    portalLink: 'https://example.test/portal',
    branding,
    ...overrides,
  };
}

async function renderText(overrides: Partial<BookingConfirmationEmailProps> = {}) {
  const html = await render(<BookingConfirmationEmail {...buildProps(overrides)} />);
  return html
    .replace(/<!-- -->/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');
}

describe('BookingConfirmationEmail office payment notice', () => {
  it('shows the heading, percentage and amount', async () => {
    const html = await renderText({ officeDeposit: { percentage: 25, amount: 812.5 } });

    expect(html).toContain('BETALEN OP KANTOOR');
    expect(html).toContain(
      "U heeft gekozen voor het 'betalen op kantoor'. Graag ontvangen wij binnen 3 werkdagen de aanbetaling van 25% (€ 812,50) bij ons op kantoor.",
    );
    expect(html).toContain('behouden wij het recht op de boeking te annuleren.');
    expect(html).toContain('Indien u liever een factuur wilt ontvangen');
    expect(html).not.toContain(OLD_TEXT);
  });

  it('puts the invoice sentence in its own paragraph', async () => {
    const html = await renderText({ officeDeposit: { percentage: 25, amount: 812.5 } });

    expect(html).toMatch(/annuleren\.<\/p>/);
  });

  it('shows decimals in Dutch notation and thousands separators', async () => {
    const html = await renderText({ officeDeposit: { percentage: 12.5, amount: 1250 } });

    expect(html).toContain('12,5% (€ 1.250,00)');
  });

  it('omits percentage and amount when no deposit is known', async () => {
    const html = await renderText({ officeDeposit: null });

    expect(html).toContain(
      'Graag ontvangen wij binnen 3 werkdagen de aanbetaling bij ons op kantoor.',
    );
    expect(html).not.toMatch(/null%|undefined%|(?<![\d.])0%/);
    expect(html).not.toContain('€ 0,00 bij');
  });

  it('keeps the Nog te betalen row', async () => {
    const html = await renderText({ officeDeposit: { percentage: 25, amount: 812.5 } });

    expect(html).toContain('Nog te betalen');
  });

  it('does not show the notice for online payments', async () => {
    const html = await renderText({
      isCashPayment: false,
      officeDeposit: { percentage: 25, amount: 812.5 },
    });

    expect(html).not.toContain('BETALEN OP KANTOOR');
    expect(html).not.toContain(OLD_TEXT);
  });
});
