import { beforeEach, describe, expect, it, vi } from 'vitest';

// Page modules call Roboto({...}) at module scope, which needs Next's
// font-loader transform; Vitest imports the files directly.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
// The registry pulls in every custom template (and their Google fonts);
// metadata never renders one.
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  CUSTOM_CHECKOUT_TEMPLATE_KEYS: [],
  resolveCustomTemplate: () => null,
  resolveCustomSuccessTemplate: () => null,
  resolveCustomCancelTemplate: () => null,
}));
// BookingSuccessTracker -> useBookingAnalytics creates a browser client at
// module scope, which throws without NEXT_PUBLIC_SUPABASE_* env vars.
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/csp-nonce', () => ({ readCspNonce: async () => undefined }));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: async () => ({ gaMeasurementId: null, gtmContainerId: null }),
}));
vi.mock('@/lib/services/booking/checkout-template-resolver', () => ({
  fetchCheckoutTemplate: async () => 'basic',
}));

const fetchOrgFaviconMock = vi.fn();
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({
  fetchOrgFavicon: (...args: unknown[]) => fetchOrgFaviconMock(...args),
}));

// Whether the request proves ownership of the booking is covered in
// authorize-booking-result.test.ts; here the proof is a given.
const authorizeMock = vi.fn(async (data: unknown) => data);
vi.mock('@/lib/services/booking/authorize-booking-result', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  authorizeBookingResult: (data: unknown) => authorizeMock(data),
}));

// Every query of these pages ends in maybeSingle()/single() on one table, so
// a chainable fake that answers per table is enough.
let rowsByTable: Record<string, unknown> = {};
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'ilike']) {
        builder[method] = () => builder;
      }
      builder.maybeSingle = async () => ({ data: rowsByTable[table] ?? null, error: null });
      builder.single = builder.maybeSingle;
      return builder;
    },
    // booking_balance is not needed for metadata; an unreadable balance is fine.
    rpc: async () => ({ data: null, error: { message: 'not available' } }),
  }),
}));

const publicBookingPage =
  await import('@/app/(public)/book/[orgSlug]/[tripSlug]/PublicBookingPage');
const successPage = await import('@/app/(public)/booking/success/BookingSuccessPage');
const cancelPage = await import('@/app/(public)/booking/cancel/BookingCancelPage');

const ORG_ID = 'org-1';
const BOOKING_ID = 'booking-1';
const SVG_ICONS = {
  icon: [{ url: '/favicons/demo-travels.svg', type: 'image/svg+xml' }],
};

const ROWS = {
  organizations: {
    id: ORG_ID,
    company_name: 'Demo Travels',
    email: null,
    phone: null,
    slug: 'demo',
  },
  trips: { id: 'trip-1', trip_name: 'Umrah juni', slug: 'umrah-juni', organization_id: ORG_ID },
  trip_booking_settings: { enable_booking_url: true, trip_is_bookable: true },
  bookings: { id: BOOKING_ID, organization_id: ORG_ID, trip_id: 'trip-1' },
};

function bookingPageMetadata() {
  return publicBookingPage.generateMetadata({
    params: Promise.resolve({ orgSlug: 'demo', tripSlug: 'umrah-juni' }),
    searchParams: Promise.resolve({}),
  } as Parameters<typeof publicBookingPage.generateMetadata>[0]);
}

function successPageMetadata() {
  return successPage.generateMetadata({
    searchParams: Promise.resolve({ booking_id: BOOKING_ID }),
  } as Parameters<typeof successPage.generateMetadata>[0]);
}

function cancelPageMetadata() {
  return cancelPage.generateMetadata({
    searchParams: Promise.resolve({ booking_id: BOOKING_ID }),
  } as Parameters<typeof cancelPage.generateMetadata>[0]);
}

beforeEach(() => {
  rowsByTable = { ...ROWS };
  fetchOrgFaviconMock.mockReset();
  authorizeMock.mockClear();
});

describe.each([
  ['public booking page', bookingPageMetadata],
  ['booking success page', successPageMetadata],
  ['booking cancel page', cancelPageMetadata],
])('%s generateMetadata', (_page, generateMetadata) => {
  it("returns the org's favicon as icons", async () => {
    fetchOrgFaviconMock.mockResolvedValue('/favicons/demo-travels.svg');

    const metadata = await generateMetadata();

    expect(fetchOrgFaviconMock).toHaveBeenCalledWith(ORG_ID);
    expect(metadata.icons).toEqual(SVG_ICONS);
    expect(metadata.title).toBeTruthy();
  });

  it('returns no icons when the org has no favicon', async () => {
    fetchOrgFaviconMock.mockResolvedValue(null);

    const metadata = await generateMetadata();

    expect(metadata).not.toHaveProperty('icons');
    expect(metadata.title).toBeTruthy();
  });
});

describe('public booking page generateMetadata for the org-branded not-found page', () => {
  it('keeps the org favicon when the trip is not bookable', async () => {
    rowsByTable.trip_booking_settings = { enable_booking_url: false, trip_is_bookable: true };
    fetchOrgFaviconMock.mockResolvedValue('/favicons/demo-travels.svg');

    const metadata = await bookingPageMetadata();

    expect(metadata.icons).toEqual(SVG_ICONS);
    expect(metadata.title).toBe('Demo Travels');
  });

  it('titles the page with the company alone when the trip has departed (card #563)', async () => {
    rowsByTable.trips = { ...ROWS.trips, start_date: '2020-01-01' };

    expect((await bookingPageMetadata()).title).toBe('Demo Travels');
  });

  it('keeps the org favicon when the trip does not exist', async () => {
    delete rowsByTable.trips;
    fetchOrgFaviconMock.mockResolvedValue('/favicons/demo-travels.svg');

    expect((await bookingPageMetadata()).icons).toEqual(SVG_ICONS);
  });

  it('returns no icons for an unknown organization', async () => {
    delete rowsByTable.organizations;
    fetchOrgFaviconMock.mockResolvedValue('/favicons/demo-travels.svg');

    expect(await bookingPageMetadata()).toEqual({});
    expect(fetchOrgFaviconMock).not.toHaveBeenCalled();
  });
});

describe.each([
  ['booking success page', successPageMetadata],
  ['booking cancel page', cancelPageMetadata],
])('%s generateMetadata without proof of the booking (card #396)', (_page, generateMetadata) => {
  it('leaks neither the trip name nor the org favicon', async () => {
    authorizeMock.mockResolvedValueOnce(null);
    fetchOrgFaviconMock.mockResolvedValue('/favicons/demo-travels.svg');

    expect(await generateMetadata()).toEqual({});
  });
});
