import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #756: the public booking page of an organization whose website runs on the site API
// answers like an unknown organization: the not-found page and empty metadata. This holds on the
// app host, the booking host and a custom booking domain, because all of them end in this page.

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  CUSTOM_CHECKOUT_TEMPLATE_KEYS: [],
  resolveCustomTemplate: () => null,
}));
// A browser client is created at module scope by a component of the page.
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/csp-nonce', () => ({ readCspNonce: async () => undefined }));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: async () => ({ gaMeasurementId: null, gtmContainerId: null }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const mocks = vi.hoisted(() => ({
  arePublicPagesOff: vi.fn(),
  fetchOrgFavicon: vi.fn(),
  queriedTables: [] as string[],
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({
  fetchOrgFavicon: mocks.fetchOrgFavicon,
}));

const rowsByTable: Record<string, unknown> = {
  organizations: { id: 'org-1', company_name: 'Demo Travel', email: null, phone: null },
  trips: { id: 'trip-1', trip_name: 'Umrah juni', slug: 'umrah-juni' },
  trip_booking_settings: { enable_booking_url: true, trip_is_bookable: true },
};
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      mocks.queriedTables.push(table);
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

const publicBookingPage =
  await import('@/app/(public)/book/[orgSlug]/[tripSlug]/PublicBookingPage');

function pageProps() {
  return {
    params: Promise.resolve({ orgSlug: 'demo', tripSlug: 'umrah-juni' }),
  } as Parameters<typeof publicBookingPage.generateMetadata>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queriedTables.length = 0;
  mocks.arePublicPagesOff.mockResolvedValue(false);
  mocks.fetchOrgFavicon.mockResolvedValue('/favicons/demo.svg');
});

describe('the public booking page with public pages on', () => {
  it('names the trip in the title', async () => {
    const metadata = await publicBookingPage.generateMetadata(pageProps());

    expect(metadata.title).toBe('Umrah juni - Demo Travel');
    expect(mocks.arePublicPagesOff).toHaveBeenCalledWith('org-1');
  });
});

describe('the public booking page with public pages off', () => {
  beforeEach(() => {
    mocks.arePublicPagesOff.mockResolvedValue(true);
  });

  it('answers the page with the not-found page before the trip is read', async () => {
    await expect(publicBookingPage.default(pageProps())).rejects.toThrow('NOT_FOUND');

    expect(mocks.notFound).toHaveBeenCalledOnce();
    expect(mocks.queriedTables).not.toContain('trips');
    expect(mocks.queriedTables).not.toContain('trip_booking_settings');
  });

  it('gives empty metadata, with neither the trip name nor the favicon of the organization', async () => {
    expect(await publicBookingPage.generateMetadata(pageProps())).toEqual({});
    expect(mocks.fetchOrgFavicon).not.toHaveBeenCalled();
  });
});

describe('the public booking page of an organization that does not exist', () => {
  it('asks no one about public pages and answers the same way', async () => {
    delete rowsByTable.organizations;
    try {
      await expect(publicBookingPage.default(pageProps())).rejects.toThrow('NOT_FOUND');
      expect(await publicBookingPage.generateMetadata(pageProps())).toEqual({});
      expect(mocks.arePublicPagesOff).not.toHaveBeenCalled();
    } finally {
      rowsByTable.organizations = { id: 'org-1', company_name: 'Demo Travel' };
    }
  });
});
