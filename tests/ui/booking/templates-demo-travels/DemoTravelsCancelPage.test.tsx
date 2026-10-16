import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CustomCancelTemplateProps } from '@/components/booking/templates/TemplateRegistry';

// next/font/google needs Next's bundler transform; Vitest imports the file raw.
vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: 'font-variable-mock' });
  return { Cinzel: font, Work_Sans: font, Oswald: font };
});

const { default: DemoTravelsCancelPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsCancelPage');

const baseProps: CustomCancelTemplateProps = {
  org: {
    companyName: 'Demo Travels',
    phone: '020 123 45 67',
    email: 'info@demotravels.test',
    website: null,
    logoUrl: null,
  },
  orgSlug: 'demo-travels',
  bookingId: 'booking-1',
  packageDescription: 'Umrah december (10 Dagen)',
  amountDue: 1000,
  paymentProviders: { ideal: true, cash: true },
  initialProvider: 'ideal',
  paymentMethod: 'deposit',
  canRetry: true,
  returnLink: '/book/demo-travels/umrah-december',
  booking: {
    bookingNumber: 'DEMO-MVAGWBI9',
    tripName: 'Umrah december',
    dateRange: '20 december 2026 t/m 29 december 2026',
    travelersCount: 2,
    totalAmount: 5190,
    paidAmount: 0,
    outstandingAmount: 1000,
    paymentMethodLabel: 'iDEAL',
  },
};

function jsonResponse(body: unknown): Response {
  return { ok: true, json: () => Promise.resolve(body) } as Response;
}

const fetchMock = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { hostname: 'localhost', href: '' },
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

function overviewValue(label: string): string | undefined {
  const overview = within(screen.getByRole('region', { name: 'Boekingsoverzicht' }));
  return overview.getByText(label).nextElementSibling?.textContent?.replace(/\s/g, ' ');
}

describe('DemoTravelsCancelPage', () => {
  it('renders the failed-payment heading and intro', () => {
    render(<DemoTravelsCancelPage {...baseProps} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Uw betaling is niet gelukt' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Er is niets afgeschreven/)).toBeInTheDocument();
  });

  it('shows nothing paid and the amount due as Openstaand in the overview', () => {
    render(<DemoTravelsCancelPage {...baseProps} />);

    expect(overviewValue('Openstaand')).toBe('€ 1.000,00');
    expect(overviewValue('Betaald')).toBe('€ 0,00');
    expect(overviewValue('Totaal bedrag')).toBe('€ 5.190,00');
    expect(overviewValue('Boekingsnummer')).toBe('DEMO-MVAGWBI9');
  });

  it('retries by patching the provider, then redirecting to the new checkout', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s1' }));
    render(<DemoTravelsCancelPage {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

    await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s1'));
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/booking/booking-1/payment-method',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ payment_provider: 'ideal' }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/booking/booking-1/checkout',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ payment_method: 'deposit' }),
      }),
    );
  });

  it('lands on the cash success page after switching to cash', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    render(<DemoTravelsCancelPage {...baseProps} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Contant betalen op kantoor' }));
    expect(overviewValue('Betaalmethode')).toBe('Contant betalen op kantoor');
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

    await waitFor(() =>
      expect(window.location.href).toBe('/booking/success?booking_id=booking-1&method=cash'),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('preselects the first offered method when the original one is disabled', () => {
    render(<DemoTravelsCancelPage {...baseProps} initialProvider="bancontact" />);

    expect(screen.getByRole('radio', { name: 'iDEAL' })).toBeChecked();
  });

  it('shows a notice and no retry button when the booking cannot be retried', () => {
    render(<DemoTravelsCancelPage {...baseProps} canRetry={false} />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Deze boeking kan niet opnieuw betaald worden. Neem contact met ons op.',
    );
    expect(screen.queryByRole('button', { name: 'Opnieuw proberen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Terug naar reisinformatie' })).toHaveAttribute(
      'href',
      '/book/demo-travels/umrah-december',
    );
  });
});
