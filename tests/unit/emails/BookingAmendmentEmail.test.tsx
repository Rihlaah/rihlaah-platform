import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import {
  BookingAmendmentEmail,
  type BookingAmendmentEmailProps,
} from '@/emails/BookingAmendmentEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#000000',
  buttonColor: '#FACC15',
  companyName: 'Test Reizen',
  companyEmail: 'info@example.test',
  companyPhone: '',
};

const baseProps: BookingAmendmentEmailProps = {
  customerName: 'Yassin Bakkali',
  bookingNumber: 'RIH-2026-0007',
  diff: {
    tripChange: null,
    rows: [{ category: 'person', label: 'Persoon toegevoegd', was: '-', now: 'Ilyas Bakkali' }],
    total: { from: 3150, to: 5240 },
  },
  money: null,
  completion: null,
  branding,
};

async function renderText(overrides: Partial<BookingAmendmentEmailProps>): Promise<string> {
  const html = await render(<BookingAmendmentEmail {...baseProps} {...overrides} />);
  return html
    .replace(/<!-- -->/g, '')
    .replace(/&nbsp;/g, ' ')
    .normalize('NFKC')
    .replace(/\s+/g, ' ');
}

describe('BookingAmendmentEmail', () => {
  it('shows the Was -> Is nu table with old and new total', async () => {
    const text = await renderText({});

    expect(text).toContain('Persoon toegevoegd');
    expect(text).toContain('Ilyas Bakkali');
    expect(text).toContain('€ 3.150,00');
    expect(text).toContain('€ 5.240,00');
    expect(text).not.toContain('Je reis is gewijzigd');
    expect(text).not.toContain('Gegevens invullen');
  });

  it('D3: starts with the trip change block', async () => {
    const text = await renderText({
      diff: { ...baseProps.diff, tripChange: { from: 'Reis T1 (1 dec)', to: 'Reis T2 (3 feb)' } },
    });

    expect(text).toContain('Je reis is gewijzigd:');
    expect(text).toContain('Reis T1 (1 dec) → Reis T2 (3 feb)');
    expect(text.indexOf('Je reis is gewijzigd')).toBeLessThan(text.indexOf('Beste Yassin'));
  });

  it('A1: shows paid, still to pay and the payment button', async () => {
    const text = await renderText({
      money: { kind: 'pay', paid: 1000, open: 4295, paymentUrl: 'https://pay.test/p/1' },
    });

    expect(text).toContain('Al betaald: <strong');
    expect(text).toContain('€ 1.000,00');
    expect(text).toContain('Nog te betalen');
    expect(text).toContain('€ 4.295,00');
    expect(text).toContain('href="https://pay.test/p/1"');
  });

  it('shows no payment button when there is no link', async () => {
    const text = await renderText({
      money: { kind: 'pay', paid: 1000, open: 200, paymentUrl: null },
    });

    expect(text).toContain('Nog te betalen');
    expect(text).not.toContain('Nu betalen');
  });

  it('#650: says an online refund was requested from the payment provider', async () => {
    const text = await renderText({ money: { kind: 'refund', amount: 2000, online: 2000 } });

    expect(text).toContain('Je ontvangt € 2.000,00 van ons terug.');
    expect(text).toContain(
      'Dit bedrag is aangevraagd bij de betaalprovider en wordt binnen enkele werkdagen op uw rekening bijgeschreven.',
    );
  });

  it('#650: names the online part of a mixed refund', async () => {
    const text = await renderText({ money: { kind: 'refund', amount: 200, online: 150 } });

    expect(text).toContain('Je ontvangt € 200,00 van ons terug.');
    expect(text).toContain(
      'Daarvan is € 150,00 aangevraagd bij de betaalprovider en wordt binnen enkele werkdagen op uw rekening bijgeschreven.',
    );
  });

  it('#650: does not mention the payment provider for a cash refund', async () => {
    const text = await renderText({ money: { kind: 'refund', amount: 200, online: 0 } });

    expect(text).toContain('Je ontvangt € 200,00 van ons terug.');
    expect(text).not.toContain('betaalprovider');
  });

  it('#650: centres the Was and Is nu columns at the same width in every row', async () => {
    const html = await renderText({ money: { kind: 'credit', amount: 150 } });

    const valueCells = html.match(/<td[^>]*style="[^"]*width:25%[^"]*"/g) ?? [];
    const labelCells = html.match(/<td[^>]*style="[^"]*width:50%[^"]*"/g) ?? [];
    expect(valueCells.length).toBeGreaterThanOrEqual(4);
    expect(valueCells.length).toBe(labelCells.length * 2);
    valueCells.forEach((cell) => expect(cell).toContain('text-align:center'));
  });

  it('shows the credit sentence', async () => {
    const text = await renderText({ money: { kind: 'credit', amount: 150 } });

    expect(text).toContain('Je hebt een tegoed van € 150,00');
  });

  it('A1: highlights the persons whose details are still needed', async () => {
    const text = await renderText({
      completion: {
        names: ['Ilyas Bakkali'],
        url: 'https://app.test/booking/complete-profile?token=abc',
      },
    });

    expect(text).toContain('Let op:');
    expect(text).toContain('van Ilyas Bakkali hebben we nog gegevens nodig');
    expect(text).toContain('kopie paspoort en pasfoto');
    expect(text).toContain('Gegevens invullen');
    expect(text).toContain('href="https://app.test/booking/complete-profile?token=abc"');
  });
});
