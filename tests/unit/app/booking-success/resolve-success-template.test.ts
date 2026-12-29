import { afterEach, describe, expect, it, vi } from 'vitest';

// Importing the page module (even for a single named export) runs its
// top-level `Roboto({...})` call, which needs Next's font-loader bundler
// transform — not present when Vitest imports the file directly.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));

// BookingSuccessTracker -> useBookingAnalytics -> actions/analytics.ts
// creates a browser Supabase client at module scope, which throws outside a
// real Next.js app without NEXT_PUBLIC_SUPABASE_* env vars.
vi.mock('@/lib/supabase/client', () => ({
  supabase: {},
}));

const fetchCheckoutTemplateMock = vi.fn();
vi.mock('@/lib/services/booking/checkout-template-resolver', () => ({
  fetchCheckoutTemplate: (...args: unknown[]) => fetchCheckoutTemplateMock(...args),
}));

const resolveCustomSuccessTemplateMock = vi.fn();
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomSuccessTemplate: (...args: unknown[]) => resolveCustomSuccessTemplateMock(...args),
}));

// Imported once (not per test / without vi.resetModules()): the mocks above
// are static for the whole file, so there is no need to re-transform this
// heavy page module for every `it` block.
const { resolveSuccessTemplate } =
  await import('@/app/(public)/booking/success/BookingSuccessPage');

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-EDGE-09: BookingSuccessPage custom template resolution', () => {
  it('fetches the stored checkout template of the organization', async () => {
    fetchCheckoutTemplateMock.mockResolvedValue('celebrity-holidays-hajj');
    resolveCustomSuccessTemplateMock.mockReturnValue('celebrity-holidays-hajj-component');

    const result = await resolveSuccessTemplate('org-1');

    expect(fetchCheckoutTemplateMock).toHaveBeenCalledWith('org-1');
    expect(resolveCustomSuccessTemplateMock).toHaveBeenCalledWith('celebrity-holidays-hajj');
    expect(result).toBe('celebrity-holidays-hajj-component');
  });

  it('returns null when the registry fails open (basic, missing, or unknown key)', async () => {
    fetchCheckoutTemplateMock.mockResolvedValue('basic');
    resolveCustomSuccessTemplateMock.mockReturnValue(null);

    const result = await resolveSuccessTemplate('org-1');

    expect(result).toBeNull();
  });
});

const { buildSuccessViewProps, buildCustomSuccessTemplateProps } =
  await import('@/app/(public)/booking/success/BookingSuccessPage');

type BookingData = Parameters<typeof buildSuccessViewProps>[0];

const FULLY_PAID = {
  total_amount: 5190,
  received: 5190,
  refunded: 0,
  refund_pending: 0,
  net_paid: 5190,
  balance: 0,
};

function bookingData(
  overrides: Partial<BookingData['booking']> = {},
  balance: BookingData['balance'] = FULLY_PAID,
): BookingData {
  return {
    booking: {
      id: 'booking-1',
      booking_number: 'DEMO-MVAGWBI9',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      pilgrims_count: 2,
      total_amount: 5190,
      deposit_amount: 1000,
      payment_method: 'full',
      payment_provider: 'ideal',
      payment_status: 'paid',
      booking_status: 'confirmed',
      ...overrides,
    },
    trip: {
      id: 'trip-1',
      trip_name: 'Umrah december',
      start_date: '2026-12-20',
      end_date: '2026-12-29',
      slug: 'umrah-december',
    },
    organization: {
      id: 'org-1',
      company_name: 'Demo Travels',
      email: 'info@demotravels.test',
      phone: '+31 20 123 45 67',
      slug: 'demo-travels',
    },
    orgSettings: null,
    analyticsConfig: { gaMeasurementId: null, gtmContainerId: null },
    faviconUrl: null,
    cspNonce: 'nonce-1',
    travelersCount: 3,
    balance,
  };
}

describe('buildCustomSuccessTemplateProps', () => {
  it('passes the org, the return link and the booking overview to the template', () => {
    const props = buildCustomSuccessTemplateProps(buildSuccessViewProps(bookingData()));

    expect(props.org).toEqual({
      companyName: 'Demo Travels',
      phone: '+31 20 123 45 67',
      email: 'info@demotravels.test',
      website: null,
      logoUrl: null,
      address: null,
      postalCode: null,
      city: null,
      cocNumber: null,
      vatNumber: null,
    });
    expect(props.returnLink).toBe('/book/demo-travels/umrah-december');
    expect(props.booking).toEqual({
      bookingNumber: 'DEMO-MVAGWBI9',
      tripName: 'Umrah december',
      dateRange: '20 december 2026 t/m 29 december 2026',
      travelersCount: 3,
      totalAmount: 5190,
      paidAmount: 5190,
      outstandingAmount: 0,
      paymentMethodLabel: 'iDEAL',
    });
  });

  // Card #451: bedless children have a booking_pilgrims row but no room place.
  it('counts every traveller, not only the room places in pilgrims_count', () => {
    const { booking } = buildCustomSuccessTemplateProps(buildSuccessViewProps(bookingData()));

    expect(booking.travelersCount).toBe(3);
  });

  // Card #445: a cash booking is received, not paid.
  it('flags a cash booking so the template does not thank for a payment', () => {
    const viewProps = buildSuccessViewProps(
      bookingData({
        payment_provider: 'cash',
        payment_status: 'unpaid',
        booking_status: 'pending',
      }),
    );

    expect(viewProps.resultState).toBe('cash_received');
    expect(buildCustomSuccessTemplateProps(viewProps).isCashBooking).toBe(true);
  });

  it('reports the outstanding balance after a deposit payment', () => {
    const depositPaid = { ...FULLY_PAID, received: 1000, net_paid: 1000, balance: 4190 };
    const viewProps = buildSuccessViewProps(
      bookingData({ payment_status: 'deposit_paid' }, depositPaid),
    );
    const { booking } = buildCustomSuccessTemplateProps(viewProps);

    expect(booking.paidAmount).toBe(1000);
    expect(booking.outstandingAmount).toBe(4190);
  });

  it('shows net_paid after a partial refund, not the sum of paid rows', () => {
    const refunded = { ...FULLY_PAID, refunded: 500, net_paid: 4690, balance: 500 };
    const { booking } = buildCustomSuccessTemplateProps(
      buildSuccessViewProps(bookingData({ payment_status: 'deposit_paid' }, refunded)),
    );

    expect(booking.paidAmount).toBe(4690);
    expect(booking.outstandingAmount).toBe(500);
  });

  it('never reports a negative outstanding amount for a credit', () => {
    const credit = { ...FULLY_PAID, net_paid: 5390, balance: -200 };
    const { booking } = buildCustomSuccessTemplateProps(
      buildSuccessViewProps(bookingData({ payment_status: 'overpaid' }, credit)),
    );

    expect(booking.paidAmount).toBe(5390);
    expect(booking.outstandingAmount).toBe(0);
  });

  it('shows nothing paid when the balance could not be read', () => {
    const { booking } = buildCustomSuccessTemplateProps(
      buildSuccessViewProps(bookingData({}, null)),
    );

    expect(booking.paidAmount).toBe(0);
    expect(booking.outstandingAmount).toBe(5190);
  });

  it('labels the cash flow from the ?method=cash query parameter', () => {
    const viewProps = buildSuccessViewProps(bookingData(), 'cash');

    expect(buildCustomSuccessTemplateProps(viewProps).booking.paymentMethodLabel).toBe(
      'Contant betalen op kantoor',
    );
  });
});

describe('buildSuccessViewProps contact details (card #396)', () => {
  it('leaves a missing phone and e-mail empty instead of a placeholder', () => {
    const data = bookingData();
    data.organization = { ...data.organization, email: null, phone: null };

    const props = buildSuccessViewProps(data);

    expect(props.organizationPhone).toBeNull();
    expect(props.organizationEmail).toBeNull();
  });
});
