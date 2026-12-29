// @vitest-environment node
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #807: every server entry point that uses the synchronous booking host helpers loads the
// database domains first. Here the domain exists only there.

const mocks = vi.hoisted(() => ({
  processCheckout: vi.fn(),
  answerProgressLink: vi.fn(),
  answerHajjRegistration: vi.fn(),
  buildPublicHajjSeasonView: vi.fn(),
  findHajjOrganizationBySlug: vi.fn(),
  findHajjSeasonBySlug: vi.fn(),
  findSeasonRow: vi.fn(),
}));

vi.mock('@/lib/services/booking/booking-domain-loader', async () => {
  const utils = await import('@/lib/utils/booking-domain-utils');
  return {
    ensureBookingDomainsLoaded: async () =>
      utils.setDatabaseBookingDomains(new Map([['boeken.acme.nl', 'acme']])),
  };
});
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'boeken.acme.nl' }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('@/lib/i18n/server/translator', () => ({ translatorFor: async () => () => '' }));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  processCheckout: mocks.processCheckout,
}));
vi.mock('@/lib/services/hajj-registration/hajj-api-language', () => ({
  hajjApiLanguage: () => ({}),
}));
vi.mock('@/lib/services/hajj-registration/hajj-api-responses', () => ({
  hajjApiError: vi.fn(),
  hajjInternalError: (_step: string, error: unknown) => {
    throw error;
  },
  readJsonBody: async () => ({}),
  refuseWhenHajjRateLimited: async () => null,
}));
vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: async () => ({
    organization: { slug: 'acme' },
    season: { slug: 'hadj-2027' },
  }),
}));
vi.mock('@/lib/services/hajj-registration/mail-requests', () => ({
  answerProgressLink: mocks.answerProgressLink,
}));
vi.mock('@/lib/services/hajj-registration/registration-request', () => ({
  answerHajjRegistration: mocks.answerHajjRegistration,
}));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationBySlug: mocks.findHajjOrganizationBySlug,
  findHajjOrganizationSettings: async () => null,
  findHajjSeasonBySlug: mocks.findHajjSeasonBySlug,
}));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: async () => false,
}));
vi.mock('@/lib/services/hajj/season-privacy-url', () => ({ seasonPrivacyUrl: async () => null }));
vi.mock('@/lib/services/hajj/build-public-season-view', () => ({
  buildPublicHajjSeasonView: mocks.buildPublicHajjSeasonView,
}));
vi.mock('@/lib/services/hajj-package/package-repository', () => ({
  findActivePackageOrganization: async () => ({ id: 'org-1', slug: 'acme' }),
}));
vi.mock('@/lib/repositories/hajj-dashboard-site-repository', () => ({
  fetchHajjOrganizationSlug: async () => 'acme',
  fetchHajjPackageSitePages: async () => [],
}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: async () => ({ organizationId: 'org-1' }),
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: () => ({}) }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: async () => true,
}));
vi.mock('@/lib/repositories/hajj-season-admin-repository', () => ({
  findOrganizationSlug: async () => 'acme',
  findSeasonRow: mocks.findSeasonRow,
}));
vi.mock('@/lib/services/hajj-seasons/hajj-season-mapper', () => ({
  toSeasonDetail: (_row: unknown, facts: object) => facts,
}));

const OWN_SEASON_URL = 'https://boeken.acme.nl/hadj/hadj-2027';
const SEASON_PARAMS = { params: Promise.resolve({ org: 'acme', season: 'hadj-2027' }) };

function hajjRequest() {
  return new NextRequest('https://boeken.acme.nl/api/public/hajj/acme/hadj-2027', {
    method: 'POST',
    headers: { host: 'boeken.acme.nl' },
  });
}

beforeEach(async () => {
  const { setDatabaseBookingDomains } = await import('@/lib/utils/booking-domain-utils');
  setDatabaseBookingDomains(new Map());
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', '');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
  mocks.findHajjOrganizationBySlug.mockResolvedValue({ id: 'org-1', slug: 'acme' });
  mocks.findHajjSeasonBySlug.mockResolvedValue({ slug: 'hadj-2027', status: 'published' });
  mocks.buildPublicHajjSeasonView.mockImplementation((input) => input);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('entry points and database booking domains', () => {
  it('returns a payment to the database domain the customer is on', async () => {
    mocks.processCheckout.mockResolvedValue({ url: 'https://pay.test', session_id: 's' });
    const { POST } = await import('@/app/api/booking/[bookingId]/checkout/route');
    const req = new NextRequest('https://preview.test/api/booking/bk-1/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://boeken.acme.nl' },
      body: JSON.stringify({ payment_method: 'full' }),
    });

    await POST(req, { params: Promise.resolve({ bookingId: 'bk-1' }) });

    expect(mocks.processCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ bookingHost: 'boeken.acme.nl' }),
    );
  });

  it('mails a progress link on the database domain', async () => {
    const { POST } = await import('@/app/api/public/hajj/[org]/[season]/progress-link/route');

    await POST(hajjRequest(), SEASON_PARAMS);

    expect(mocks.answerProgressLink).toHaveBeenCalledWith(
      expect.objectContaining({ seasonUrl: OWN_SEASON_URL }),
    );
  });

  it('puts the database domain in the registration mail', async () => {
    const { POST } = await import('@/app/api/public/hajj/[org]/[season]/registrations/route');

    await POST(hajjRequest(), SEASON_PARAMS);

    const [{ linksFor }] = mocks.answerHajjRegistration.mock.calls[0];
    expect(linksFor('reg-1').seasonUrl).toBe(OWN_SEASON_URL);
  });

  it('keeps the links of the Hajj page short on the database domain', async () => {
    const { getPublicHajjSeason } = await import('@/lib/services/hajj/public-season-service');

    const view = await getPublicHajjSeason('acme', 'hadj-2027');

    expect(view).toMatchObject({ basePath: '/hadj/hadj-2027' });
  });

  it('keeps the links of the package page short on the database domain', async () => {
    const { findHajjPackagePage } = await import('@/lib/services/hajj-package/page/package-page');

    const view = await findHajjPackagePage('acme', 'hadj-2027');

    expect(view).toMatchObject({ basePath: '/hadj/hadj-2027' });
  });

  it('mails the package link on the database domain', async () => {
    const { hajjPackageLink } = await import('@/lib/services/hajj-package-link/package-link');

    const link = await hajjPackageLink({
      organizationId: 'org-1',
      seasonSlug: 'hadj-2027',
      token: 'tok',
    });

    expect(link).toBe(`${OWN_SEASON_URL}/pakket?token=tok`);
  });

  it('shows the organizer the address on the database domain', async () => {
    mocks.findSeasonRow.mockResolvedValue({ slug: 'hadj-2027' });
    const { getHajjSeason } = await import('@/lib/services/hajj-seasons/hajj-season-service');

    const detail = await getHajjSeason({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonId: '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f',
    });

    expect(detail.addresses.ownUrl).toBe(OWN_SEASON_URL);
  });
});
