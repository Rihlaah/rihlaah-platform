import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../../stubs/intl-render';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PaymentStatusResult } from '@/lib/services/payment/payment-status-client';
import type { ReactElement, ReactNode } from 'react';

const { render } = intlRenderers();

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));

const redirectMock = vi.fn((target: string) => {
  throw new Error(`NEXT_REDIRECT:${target}`);
});
vi.mock('next/navigation', () => ({ redirect: (target: string) => redirectMock(target) }));

let requestHost: string | null = 'app.rihlaah.com';
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (name: string) => (name === 'host' ? requestHost : null) }),
}));

const fetchPaymentStatusMock = vi.fn<(query: unknown) => Promise<PaymentStatusResult>>();
vi.mock('@/lib/services/payment/payment-status-client', () => ({
  fetchPaymentStatus: (query: unknown) => fetchPaymentStatusMock(query),
}));
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({ fetchOrgFavicon: async () => null }));

vi.mock('@/components/public/BookingNotFound', () => ({
  default: () => <div>booking-not-found</div>,
}));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/public/ReturnPoller', () => ({
  default: (props: {
    paidUrl: string;
    failedUrl: string;
    fallbackUrl: string;
    exhaustedUrl?: string;
    paymentId?: string;
  }) => (
    <div
      data-testid="return-poller"
      data-paid={props.paidUrl}
      data-failed={props.failedUrl}
      data-fallback={props.fallbackUrl}
      data-exhausted={props.exhaustedUrl ?? ''}
      data-payment={props.paymentId ?? ''}
    />
  ),
}));

// Every query ends in maybeSingle() on one table; answer per table.
let rowsByTable: Record<string, unknown> = {};
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq']) {
        builder[method] = () => builder;
      }
      builder.maybeSingle = async () => ({ data: rowsByTable[table] ?? null, error: null });
      return builder;
    },
  }),
}));

const { default: BookingReturnPage, parseReturnParams } =
  await import('@/app/(public)/booking/return/BookingReturnPage');

const BOOKING_ID = '22222222-2222-4222-8222-222222222222';
const PAYMENT_ID = '11111111-1111-4111-8111-111111111111';

const ROWS = {
  bookings: { organization_id: 'org-1' },
  organizations: {
    id: 'org-1',
    company_name: 'Umrah Travel',
    email: 'info@umrah.nl',
    phone: null,
    slug: 'umrah-travel',
  },
  organization_booking_settings: null,
};

function statusOf(normalized: 'initiated' | 'paid' | 'failed'): PaymentStatusResult {
  return {
    kind: 'found',
    status: {
      booking_id: BOOKING_ID,
      payment_id: PAYMENT_ID,
      processor: 'mollie',
      normalized,
      external_status: normalized,
    },
  };
}

async function renderPage(params: Record<string, string>) {
  const element = await BookingReturnPage({ searchParams: Promise.resolve(params) });
  return render(element as ReactElement);
}

beforeEach(() => {
  vi.clearAllMocks();
  rowsByTable = { ...ROWS };
  requestHost = 'app.rihlaah.com';
});

describe('parseReturnParams', () => {
  it('accepts a booking id with or without a payment id', () => {
    expect(parseReturnParams({ booking_id: BOOKING_ID })).toEqual({ bookingId: BOOKING_ID });
    expect(parseReturnParams({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID })).toEqual({
      bookingId: BOOKING_ID,
      paymentId: PAYMENT_ID,
    });
  });

  it('rejects a missing or malformed booking id and a malformed payment id', () => {
    expect(parseReturnParams({})).toBeNull();
    expect(parseReturnParams({ booking_id: 'abc' })).toBeNull();
    expect(parseReturnParams({ booking_id: BOOKING_ID, payment_id: 'tr_123' })).toBeNull();
  });
});

describe('BookingReturnPage', () => {
  it('renders not-found for invalid params without calling payment-status', async () => {
    await renderPage({ booking_id: 'nope' });
    expect(screen.getByText('booking-not-found')).toBeInTheDocument();
    expect(fetchPaymentStatusMock).not.toHaveBeenCalled();
  });

  it('renders not-found for an unknown booking without calling payment-status', async () => {
    rowsByTable = {};
    await renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID });
    expect(screen.getByText('booking-not-found')).toBeInTheDocument();
    expect(fetchPaymentStatusMock).not.toHaveBeenCalled();
  });

  it('redirects a paid payment to the success page', async () => {
    fetchPaymentStatusMock.mockResolvedValue(statusOf('paid'));
    await expect(renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID })).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(fetchPaymentStatusMock).toHaveBeenCalledWith({ paymentId: PAYMENT_ID });
    expect(redirectMock).toHaveBeenCalledWith(
      `/booking/success?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`,
    );
  });

  it('redirects a failed payment to the org-scoped cancel page on the shared host', async () => {
    requestHost = 'book.rihlaah.com';
    fetchPaymentStatusMock.mockResolvedValue(statusOf('failed'));
    await expect(renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID })).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(redirectMock).toHaveBeenCalledWith(
      `/umrah-travel/booking/cancel?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`,
    );
  });

  it('renders the processing page with the poller while the payment is pending', async () => {
    fetchPaymentStatusMock.mockResolvedValue(statusOf('initiated'));
    await renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID });

    expect(screen.getByText('Betaling wordt verwerkt…')).toBeInTheDocument();
    const poller = screen.getByTestId('return-poller');
    expect(poller).toHaveAttribute(
      'data-paid',
      `/booking/success?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`,
    );
    expect(poller).toHaveAttribute(
      'data-failed',
      `/booking/cancel?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`,
    );
    expect(poller).toHaveAttribute('data-payment', PAYMENT_ID);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('keeps a payment still open after polling on the status link, not the retry page (UC-PLAT-135)', async () => {
    fetchPaymentStatusMock.mockResolvedValue(statusOf('initiated'));
    await renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID });

    const poller = screen.getByTestId('return-poller');
    expect(poller).toHaveAttribute(
      'data-fallback',
      `/booking/success?booking_id=${BOOKING_ID}&payment_id=${PAYMENT_ID}`,
    );
    expect(poller).toHaveAttribute('data-exhausted', '');
  });

  it('renders the processing page when payment-status is unavailable', async () => {
    fetchPaymentStatusMock.mockResolvedValue({ kind: 'unavailable' });
    await renderPage({ booking_id: BOOKING_ID });

    expect(fetchPaymentStatusMock).toHaveBeenCalledWith({ bookingId: BOOKING_ID });
    expect(screen.getByTestId('return-poller')).toBeInTheDocument();
  });

  it('renders not-found when payment-status does not know the payment', async () => {
    fetchPaymentStatusMock.mockResolvedValue({ kind: 'not_found' });
    await renderPage({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID });
    expect(screen.getByText('booking-not-found')).toBeInTheDocument();
  });
});

// Card #703: the processing page of the default template, in each language.
describe('BookingReturnPage language', () => {
  it.each([
    ['en', 'Processing your payment…'],
    ['ar', 'جار معالجة الدفع…'],
  ] as const)('words the processing page in %s', async (locale, title) => {
    fetchPaymentStatusMock.mockResolvedValue(statusOf('initiated'));
    const element = await BookingReturnPage({
      searchParams: Promise.resolve({ booking_id: BOOKING_ID, payment_id: PAYMENT_ID }),
    });
    render(element as ReactElement, { wrapper: await intlWrapper(locale) });
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByTestId('return-poller')).toBeInTheDocument();
  });
});
