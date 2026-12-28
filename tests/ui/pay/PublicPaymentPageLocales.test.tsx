import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import PublicPaymentPage from '@/app/(public)/pay/[id]/PublicPaymentPage';

// Card #703: the public pay page and its pay button in English and Arabic. The
// Dutch page is covered by PublicPaymentPage.test.tsx and PaymentClient.test.tsx.

const paymentRow = vi.fn();
const openBalance = vi.fn();

vi.mock('next/font/google', () => ({ Roboto: () => ({ className: 'roboto' }) }));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: async () => ({ balance: openBalance() }),
}));
vi.mock('@/lib/services/payment/payment-status-client', () => ({
  fetchPaymentStatus: async () => null,
}));
vi.mock('@/lib/supabase/admin', () => {
  const single = (table: string) =>
    Promise.resolve({
      data:
        table === 'booking_payments'
          ? paymentRow()
          : { id: 'org-1', company_name: 'Org S', email: 'info@org.test', phone: '0600' },
      error: null,
    });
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

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pay-1',
    amount: 1234.5,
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
      trip: { id: 't-1', trip_name: 'Umrah winter' },
    },
    ...overrides,
  };
}

async function renderPage(locale: EnabledLocale, search: Record<string, string> = {}) {
  const page = await PublicPaymentPage({
    params: Promise.resolve({ id: 'pay-1' }),
    searchParams: Promise.resolve(search),
  });
  return render(page, { wrapper: await intlWrapper(locale) });
}

describe('PublicPaymentPage in English and Arabic', () => {
  beforeEach(() => {
    paymentRow.mockReset();
    paymentRow.mockReturnValue(row());
    openBalance.mockReturnValue(5000);
  });

  it('writes the payment request in English with the amount in English notation', async () => {
    await renderPage('en');
    expect(screen.getByRole('heading', { name: 'Payment request from Org S' })).toBeInTheDocument();
    expect(screen.getByText('Amount to pay')).toBeInTheDocument();
    expect(screen.getByText('€1,234.50')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();
  });

  it('writes the payment request in Arabic with Western digits and an LTR booking number', async () => {
    const { container } = await renderPage('ar');
    expect(container.textContent).toContain('طلب دفع من \u2068Org S\u2069');
    expect(screen.getByText('المبلغ المستحق')).toBeInTheDocument();
    expect(container.textContent).toContain('1,234.50');
    expect(container.textContent).not.toMatch(/[٠-٩]/);
    expect(screen.getByRole('button', { name: 'دفع' })).toBeInTheDocument();
    expect(screen.getByText('#A-1')).toHaveAttribute('dir', 'ltr');
  });

  it('keeps the trip name and description as stored', async () => {
    await renderPage('en');
    expect(screen.getByText('Umrah winter')).toHaveAttribute('dir', 'auto');
    expect(screen.getByText('Restbetaling')).toBeInTheDocument();
  });

  it('shows the failed notice and the retry button label', async () => {
    await renderPage('en', { status: 'failed' });
    expect(screen.getByRole('alert')).toHaveTextContent('Payment failed. Please try again.');
    expect(screen.getByRole('button', { name: 'Pay again' })).toBeInTheDocument();
  });

  it('explains a cancelled booking in Arabic', async () => {
    paymentRow.mockReturnValue(row({ booking: { ...row().booking, booking_status: 'cancelled' } }));
    const { container } = await renderPage('ar');
    expect(screen.getByRole('heading', { name: 'الدفع غير متاح' })).toBeInTheDocument();
    expect(screen.getByText('هل تحتاج إلى مساعدة؟')).toBeInTheDocument();
    expect(container.textContent).toContain('البريد الإلكتروني: \u2068info@org.test\u2069');
  });

  it('explains a link closed by an amendment in English', async () => {
    paymentRow.mockReturnValue(
      row({ stripe_status: 'expired', external_status: 'closed_by_rihlaah' }),
    );
    await renderPage('en');
    expect(
      screen.getByRole('heading', { name: 'Payment link no longer valid' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay' })).toBeNull();
  });

  it('shows the overpaid message with both amounts in English', async () => {
    paymentRow.mockReturnValue(row({ amount: 400 }));
    openBalance.mockReturnValue(150);
    await renderPage('en');
    expect(
      screen.getByRole('heading', { name: 'Outstanding balance changed' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The amount of this payment link (€400.00) is higher than the current outstanding balance (€150.00).',
      ),
    ).toBeInTheDocument();
  });
});

describe('PaymentClient request language', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://supabase.test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function clickPay(locale: EnabledLocale, status: number, body: unknown) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetchMock);
    const { default: PaymentClient } = await import('@/app/(public)/pay/[id]/PaymentClient');
    render(<PaymentClient paymentId="pay-1" buttonColor="#000" />, {
      wrapper: await intlWrapper(locale),
    });
    return { fetchMock, payButtonName: locale === 'ar' ? 'دفع' : 'Pay' };
  }

  it('sends the page language to payment-checkout and words a known refusal in English', async () => {
    const { fetchMock, payButtonName } = await clickPay('en', 409, {
      code: 'AMENDMENT_IN_PROGRESS',
      error: 'technical',
    });
    fireEvent.click(screen.getByRole('button', { name: payButtonName }));
    expect(await screen.findByText(/This booking is being changed right now/)).toBeInTheDocument();
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)['x-app-locale']).toBe('en');
  });

  it('words a known refusal in Arabic', async () => {
    const { payButtonName } = await clickPay('ar', 409, { code: 'PAYMENT_LINK_EXPIRED' });
    fireEvent.click(screen.getByRole('button', { name: payButtonName }));
    expect(
      await screen.findByText('رابط الدفع هذا لم يعد صالحا', { exact: false }),
    ).toBeInTheDocument();
  });
});
