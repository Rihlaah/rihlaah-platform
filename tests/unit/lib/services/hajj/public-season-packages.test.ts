import { beforeEach, describe, expect, it, vi } from 'vitest';

import { packageRow } from '../../../../stubs/hajj-overview';

// The public Hajj page with its packages overview, and without it when the read fails: a platform
// can be live before its backend has the tables, and registration must keep working then.

const mocks = vi.hoisted(() => ({
  listPublicOverviewRows: vi.fn(),
  findHajjSeasonBySlug: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'book.rihlaah.com' }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('@/lib/i18n/server/translator', () => ({ translatorFor: async () => () => '' }));
vi.mock('@/lib/auth/organizer-caller', () => ({
  createCookieUserClientFor: vi.fn(),
  resolveOrganizerCaller: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));
vi.mock('@/lib/services/booking/booking-domain-loader', () => ({
  ensureBookingDomainsLoaded: async () => undefined,
}));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({ arePublicPagesOff: async () => false }));
vi.mock('@/lib/services/hajj/season-privacy-url', () => ({ seasonPrivacyUrl: async () => null }));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationBySlug: async () => ({ id: 'org-1', slug: 'reizen', company_name: 'Reizen' }),
  findHajjOrganizationSettings: async () => null,
  findHajjSeasonBySlug: mocks.findHajjSeasonBySlug,
}));
vi.mock('@/lib/repositories/hajj-package-overview-repository', () => ({
  listPublicOverviewRows: mocks.listPublicOverviewRows,
}));

const { getPublicHajjSeason } = await import('@/lib/services/hajj/public-season-service');

function season(features: unknown) {
  return {
    id: 'season-1',
    organization_id: 'org-1',
    label: 'Hadj 2027',
    slug: 'hadj-2027',
    status: 'published',
    expected_start_date: '2027-05-01',
    expected_end_date: '2027-05-25',
    content: null,
    features,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.listPublicOverviewRows.mockReset();
  mocks.findHajjSeasonBySlug.mockResolvedValue(season({ packages: true }));
});

describe('the packages overview of the public Hajj page', () => {
  it('is part of the view when the switch is on and a package has data', async () => {
    mocks.listPublicOverviewRows.mockResolvedValue([packageRow()]);

    const view = await getPublicHajjSeason('reizen', 'hadj-2027');

    expect(view?.packages?.items.map((item) => item.name)).toEqual(['Pakket 201']);
  });

  it('is left out, with the rest of the page intact, when the read fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.listPublicOverviewRows.mockRejectedValue(
      new Error('relation "hajj_package_stays" does not exist'),
    );

    const view = await getPublicHajjSeason('reizen', 'hadj-2027');

    expect(view?.packages).toBeNull();
    expect(view?.season.slug).toBe('hadj-2027');
    expect(view?.registrationState).toBeDefined();
    expect(log).toHaveBeenCalledWith('[hajj] packages overview read failed', expect.any(Error));
  });

  it('is not read at all while the switch is off', async () => {
    mocks.findHajjSeasonBySlug.mockResolvedValue(season({}));

    const view = await getPublicHajjSeason('reizen', 'hadj-2027');

    expect(view?.packages).toBeNull();
    expect(mocks.listPublicOverviewRows).not.toHaveBeenCalled();
  });
});
