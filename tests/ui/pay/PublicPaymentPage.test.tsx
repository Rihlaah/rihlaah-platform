import React from 'react';

import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../stubs/intl-render';

import PublicPaymentPage from '@/app/(public)/pay/[id]/PublicPaymentPage';

const { render } = intlRenderers();

// Card #646 §11 / test plan A3: an organizer link closed by an amendment shows the
// plain "niet meer geldig" text up front, without a pay button.

const paymentRow = vi.fn();

vi.mock('next/font/google', () => ({ Roboto: () => ({ className: 'roboto' }) }));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: async () => ({ balance: 4295 }),
}));
vi.mock('@/lib/services/payment/payment-status-client', () => ({
  fetchPaymentStatus: async () => null,
}));
vi.mock('@/lib/supabase/admin', () => {
  const single = (table: string) => {
    if (table === 'booking_payments') {
      return Promise.resolve({ data: paymentRow(), error: null });
    }
    return Promise.resolve({
      data: { id: 'org-1', company_name: 'Org S', email: 'info@org.test', phone: '0600' },
      error: null,
    });
  };
  const builder = (table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      single: () => single(table),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    };
    return chain;
  };
  return { getSupabaseAdmin: () => ({ from: builder }) };
});

function row(overrides: Record<string, unknown>) {
  return {
    id: 'pay-1',
    amount: 4295,
    currency: 'eur',
    payment_type: 'remainder',
    stripe_status: 'pending',
    description: 'Restbetaling',
    booking_id: 'b-1',
    payment_processor: 'stripe',
    payment_provider: 'link',
    external_status: null,
    external_payment_id: null,
    booking: {
      id: 'b-1',
      booking_number: 'A-1',
      organization_id: 'org-1',
      booking_status: 'confirmed',
      payment_status: 'deposit_paid',
      total_amount: 5240,
      trip: { id: 't-1', trip_name: 'Testreis wijzigen' },
    },
    ...overrides,
  };
}

async function renderPage() {
  const page = await PublicPaymentPage({
    params: Promise.resolve({ id: 'pay-1' }),
    searchParams: Promise.resolve({}),
  });
  render(page);
}

describe('PublicPaymentPage', () => {
  beforeEach(() => {
    paymentRow.mockReset();
  });

  it('A3: a link closed by Rihlaah shows the plain text and no pay button', async () => {
    paymentRow.mockReturnValue(
      row({ stripe_status: 'expired', external_status: 'closed_by_rihlaah' }),
    );
    await renderPage();
    expect(
      screen.getByText('Deze betaallink is niet meer geldig. Neem contact op met de organisatie.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Betalen' })).toBeNull();
  });

  it('keeps the pay form for an organizer link that merely timed out', async () => {
    paymentRow.mockReturnValue(row({ stripe_status: 'expired', external_status: null }));
    await renderPage();
    expect(screen.getByRole('button', { name: 'Betalen' })).toBeInTheDocument();
    expect(screen.queryByText(/niet meer geldig/)).toBeNull();
  });

  it('keeps the pay form for an ordinary expired checkout row', async () => {
    paymentRow.mockReturnValue(row({ stripe_status: 'expired', payment_provider: 'stripe' }));
    await renderPage();
    expect(screen.getByRole('button', { name: 'Betalen' })).toBeInTheDocument();
    expect(screen.queryByText(/niet meer geldig/)).toBeNull();
  });
});
