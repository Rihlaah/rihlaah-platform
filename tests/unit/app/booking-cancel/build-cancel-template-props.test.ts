import { describe, expect, it, vi } from 'vitest';

// Same module-level font loaders and registry as extract-branding.test.ts.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('next/font/local', () => ({
  default: () => ({ className: 'metropolis-mock' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));

const { buildCustomCancelTemplateProps } =
  await import('@/app/(public)/booking/cancel/BookingCancelPage');

type LoadedBookingData = Parameters<typeof buildCustomCancelTemplateProps>[0];

// A fixed "today" before the fixture trip's 2026-12-20 start date, so the
// departure rule (card #563) does not make these tests depend on the clock.
const BEFORE_DEPARTURE = new Date('2026-10-30T12:00:00Z');

function loadedData(
  overrides: Partial<LoadedBookingData['booking']> = {},
  balance: LoadedBookingData['balance'] = null,
): LoadedBookingData {
  return {
    booking: {
      id: 'booking-1',
      booking_number: 'DEMO-MVAGWBI9',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      booking_status: 'pending',
      payment_status: 'unpaid',
      payment_method: 'full',
      payment_provider: 'ideal',
      pilgrims_count: 2,
      total_amount: 5190,
      deposit_amount: 1000,
      room_selection: null,
      ...overrides,
    },
    trip: {
      id: 'trip-1',
      slug: 'umrah-december',
      trip_name: 'Umrah december',
      organization_id: 'org-1',
      start_date: '2026-12-20',
      end_date: '2026-12-29',
    },
    organization: {
      id: 'org-1',
      company_name: 'Demo Travels',
      email: 'info@demotravels.test',
      phone: null,
      slug: 'demo-travels',
      website: null,
    },
    orgSettings: null,
    tripSettings: null,
    processorSettings: null,
    balance,
  };
}

describe('buildCustomCancelTemplateProps', () => {
  // Card #451: the overview counts bedless children too.
  it('uses the counted travellers when the page loaded them', () => {
    const data = { ...loadedData(), travelersCount: 3 };

    expect(buildCustomCancelTemplateProps(data).booking.travelersCount).toBe(data.travelersCount);
  });

  it('offers no retry once the trip has departed (card #563)', () => {
    const onDepartureDay = new Date('2026-12-20T08:00:00Z');

    expect(buildCustomCancelTemplateProps(loadedData(), onDepartureDay).canRetry).toBe(false);
  });

  it('keeps the existing cancel contract fields', () => {
    const props = buildCustomCancelTemplateProps(loadedData(), BEFORE_DEPARTURE);

    expect(props.bookingId).toBe('booking-1');
    expect(props.orgSlug).toBe('demo-travels');
    expect(props.amountDue).toBe(5190);
    expect(props.initialProvider).toBe('ideal');
    expect(props.canRetry).toBe(true);
    expect(props.returnLink).toBe('/book/demo-travels/umrah-december');
  });

  it('adds the booking overview with the full amount outstanding', () => {
    expect(buildCustomCancelTemplateProps(loadedData()).booking).toEqual({
      bookingNumber: 'DEMO-MVAGWBI9',
      tripName: 'Umrah december',
      dateRange: '20 december 2026 t/m 29 december 2026',
      travelersCount: 2,
      totalAmount: 5190,
      paidAmount: 0,
      outstandingAmount: 5190,
      paymentMethodLabel: 'iDEAL',
    });
  });

  it('owes only the deposit and reports nothing paid for an unpaid deposit booking', () => {
    const { booking } = buildCustomCancelTemplateProps(loadedData({ payment_method: 'deposit' }));

    expect(booking.outstandingAmount).toBe(1000);
    expect(booking.paidAmount).toBe(0);
  });

  it('reports the deposit as paid once the deposit has been paid', () => {
    const depositPaid = {
      total_amount: 5190,
      received: 1000,
      refunded: 0,
      refund_pending: 0,
      net_paid: 1000,
      balance: 4190,
    };
    const props = buildCustomCancelTemplateProps(
      loadedData({ payment_method: 'full', payment_status: 'deposit_paid' }, depositPaid),
    );

    expect(props.booking.paidAmount).toBe(1000);
    expect(props.amountDue).toBe(4190);
  });

  it('hides the methods a Mollie organization has not activated', () => {
    const data = {
      ...loadedData(),
      orgSettings: {
        branding_header_background_color: null,
        branding_logo_url: null,
        branding_secondary_color: null,
        branding_background_color: null,
        branding_button_color: null,
        payment_providers_default: { ideal: true, credit_card: true, cash: true },
      },
      processorSettings: {
        payment_processor: 'mollie',
        mollie_profile_id: 'pfl_main',
        mollie_methods: { ideal: 'activated', creditcard: 'pending-review' },
      },
    };

    expect(buildCustomCancelTemplateProps(data).paymentProviders).toMatchObject({
      ideal: true,
      credit_card: false,
      creditcard: false,
      cash: true,
    });
  });

  it('offers one generic online method for a Stripe organization', () => {
    const data = {
      ...loadedData(),
      tripSettings: { payment_providers: { ideal: true, credit_card: true } },
      processorSettings: {
        payment_processor: 'stripe',
        stripe_account_id: 'acct_1',
        stripe_charges_enabled: true,
        mollie_methods: null,
      },
    };

    const providers = buildCustomCancelTemplateProps(data).paymentProviders;

    expect(providers).toMatchObject({ online: true, ideal: false, credit_card: false });
  });

  // Card #297: the retry page offers what checkout accepts (isOnlinePaymentAvailable).
  it('offers no online method for a Stripe organization without an account', () => {
    const data = {
      ...loadedData(),
      tripSettings: { payment_providers: { ideal: true, credit_card: true, cash: true } },
      processorSettings: { payment_processor: 'stripe', mollie_methods: null },
    };

    const providers = buildCustomCancelTemplateProps(data).paymentProviders;

    expect(providers).toMatchObject({ online: false, ideal: false, cash: true });
  });
});
