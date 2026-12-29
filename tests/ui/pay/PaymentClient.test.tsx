import React from 'react';

import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../stubs/intl-render';

import PaymentClient from '@/app/(public)/pay/[id]/PaymentClient';

const { render } = intlRenderers();

// Card #646 §11: a refused checkout shows plain text, not a technical error.

function answer(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

describe('PaymentClient refusals', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://supabase.test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    [
      'PAYMENT_LINK_EXPIRED',
      'Deze betaallink is niet meer geldig. Neem contact op met de organisatie.',
    ],
    ['AMENDMENT_IN_PROGRESS', 'Deze boeking wordt op dit moment gewijzigd.'],
    ['AMOUNT_EXCEEDS_OPEN', 'Dit bedrag is hoger dan wat er nog openstaat.'],
  ])('shows the text for %s', async (code, text) => {
    answer(409, { code, error: 'technical' });
    render(<PaymentClient paymentId="pay-1" buttonColor="#000" />);
    fireEvent.click(screen.getByRole('button', { name: 'Betalen' }));
    expect(await screen.findByText(new RegExp(text.replace('.', '\\.')))).toBeInTheDocument();
    expect(screen.queryByText('technical')).toBeNull();
    expect(screen.getByRole('button', { name: 'Betalen' })).toBeEnabled();
  });

  it.each([
    ['a 503 with an HTML body', () => new Response('<html>down</html>', { status: 503 })],
    [
      'a 500 from Stripe',
      () => new Response(JSON.stringify({ error: 'Stripe 500' }), { status: 500 }),
    ],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'an HTML page with status 200',
      () =>
        new Response('<html>portal</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    ],
  ])('shows a Dutch payment error and allows a retry after %s', async (_name, respond) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond()),
    );
    render(<PaymentClient paymentId="pay-1" buttonColor="#000" />);
    fireEvent.click(screen.getByRole('button', { name: 'Betalen' }));
    const message = await screen.findByText(/De betaling kon niet worden gestart/);
    expect(message.textContent).toMatch(/opnieuw/);
    expect(document.body.textContent).not.toMatch(/Failed to fetch|Stripe|<html/);
    expect(screen.getByRole('button', { name: 'Betalen' })).toBeEnabled();
  });
});
