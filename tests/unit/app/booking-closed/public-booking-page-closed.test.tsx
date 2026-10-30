import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Same module-scope stubs as booking-pages-favicon-metadata.test.ts: the page
// pulls in Google fonts, the template registry and a few per-request helpers.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  CUSTOM_CHECKOUT_TEMPLATE_KEYS: [],
  resolveCustomTemplate: () => null,
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/csp-nonce', () => ({ readCspNonce: async () => undefined }));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: async () => ({ gaMeasurementId: null, gtmContainerId: null }),
}));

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
  }),
}));

const { default: PublicBookingPage } =
  await import('@/app/(public)/book/[orgSlug]/[tripSlug]/PublicBookingPage');

const OPEN_SETTINGS = { enable_booking_url: true, trip_is_bookable: true, is_sold_out: false };
const ROWS = {
  organizations: { id: 'org-1', company_name: 'Demo Travels', slug: 'demo' },
  trips: {
    id: 'trip-1',
    trip_name: 'Umrah juni',
    start_date: '2099-06-01',
    end_date: '2099-06-10',
  },
  trip_booking_settings: OPEN_SETTINGS,
};

function renderPage() {
  return PublicBookingPage({
    params: Promise.resolve({ orgSlug: 'demo', tripSlug: 'umrah-juni' }),
    searchParams: Promise.resolve({}),
  } as Parameters<typeof PublicBookingPage>[0]);
}

async function expectClosedPage() {
  render(await renderPage());
  expect(screen.getByRole('heading', { name: 'Boeken is gesloten' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Umrah juni' })).toBeInTheDocument();
}

beforeEach(() => {
  rowsByTable = { ...ROWS };
});

describe('public booking page closed state (card #563)', () => {
  it('shows the closed page for a departed trip', async () => {
    rowsByTable.trips = { ...ROWS.trips, start_date: '2020-01-01' };

    await expectClosedPage();
  });

  it.each([
    ['booking URL off', { ...OPEN_SETTINGS, enable_booking_url: false }],
    ['trip not bookable', { ...OPEN_SETTINGS, trip_is_bookable: false }],
  ])('shows the closed page with %s', async (_label, settings) => {
    rowsByTable.trip_booking_settings = settings;

    await expectClosedPage();
  });

  it('still answers not-found for an unknown trip', async () => {
    delete rowsByTable.trips;

    await expect(renderPage()).rejects.toThrow();
  });
});
