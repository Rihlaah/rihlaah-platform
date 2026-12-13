import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PaymentClient from '@/app/(public)/pay/[id]/PaymentClient';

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
});
