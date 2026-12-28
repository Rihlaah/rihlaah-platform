import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #766: the booking URL of a Hajj trip answers like a closed one: the not-found page, and no
// trip name in the tab, even when its booking switches are on.

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  CUSTOM_CHECKOUT_TEMPLATE_KEYS: [],
  // A template that lists other trips, so the page reads them.
  resolveCustomTemplate: () => () => null,
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/csp-nonce', () => ({ readCspNonce: async () => undefined }));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: async () => ({ gaMeasurementId: null, gtmContainerId: null }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const mocks = vi.hoisted(() => ({
  filters: [] as { table: string; column: string; value: unknown }[],
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: async () => false,
}));
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({
  fetchOrgFavicon: async () => null,
}));

const ROWS: Record<string, Record<string, unknown>> = {
  organizations: { id: 'org-1', company_name: 'Demo Travel', email: null, phone: null },
  trips: {
    id: 'trip-1',
    trip_name: 'Hadj 2027',
    slug: 'hadj-2027',
    start_date: '2099-05-01',
    end_date: '2099-05-21',
    type: 'hajj',
  },
  trip_booking_settings: { enable_booking_url: true, trip_is_bookable: true },
};

// A row holds only the selected columns, so a page that does not ask for `type` cannot see it.
function project(row: Record<string, unknown> | undefined, columns: string) {
  if (!row || columns.includes('*') || columns.includes('(')) {
    return row ?? null;
  }
  const names = columns.split(',').map((name) => name.trim());
  return Object.fromEntries(Object.entries(row).filter(([name]) => names.includes(name)));
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      let columns = '*';
      const builder: Record<string, unknown> = {
        select: (selected: string) => {
          columns = selected;
          return builder;
        },
        then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
      };
      for (const method of ['neq', 'ilike', 'in', 'gt', 'order', 'limit']) {
        builder[method] = () => builder;
      }
      builder.eq = (column: string, value: unknown) => {
        mocks.filters.push({ table, column, value });
        return builder;
      };
      builder.maybeSingle = async () => ({ data: project(ROWS[table], columns), error: null });
      builder.single = builder.maybeSingle;
      return builder;
    },
    rpc: async () => ({ data: [], error: null }),
  }),
}));

const publicBookingPage =
  await import('@/app/(public)/book/[orgSlug]/[tripSlug]/PublicBookingPage');

function pageProps() {
  return {
    params: Promise.resolve({ orgSlug: 'demo', tripSlug: 'hadj-2027' }),
  } as Parameters<typeof publicBookingPage.generateMetadata>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.filters.length = 0;
});

describe('the public booking page of a Hajj trip', () => {
  it('does not name the trip in the title', async () => {
    const metadata = await publicBookingPage.generateMetadata(pageProps());

    expect(JSON.stringify(metadata)).not.toContain('Hadj 2027');
  });

  it('answers with the not-found page', async () => {
    await expect(publicBookingPage.default(pageProps())).rejects.toThrow('NOT_FOUND');

    expect(mocks.notFound).toHaveBeenCalledOnce();
  });
});

describe('the public booking page of an Umrah trip', () => {
  it('offers only Umrah trips as the other trips', async () => {
    const hajjTrip = ROWS.trips;
    ROWS.trips = { ...hajjTrip, type: 'umrah' };
    try {
      await publicBookingPage.default(pageProps());
    } finally {
      ROWS.trips = hajjTrip;
    }

    expect(mocks.filters).toContainEqual({ table: 'trips', column: 'type', value: 'umrah' });
  });
});
