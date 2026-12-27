// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #769: which "pakketgegevens doorgeven" page a mail links to. The website of an organisation
// on the site API with its own page gets that page; an organisation with its own booking domain gets
// our page there; everyone else gets ours on the app host. Ours is also the answer when the website
// cannot be read.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null, sendAlert: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { hajjPackageLink, hajjSeasonLink } =
  await import('@/lib/services/hajj-package-link/package-link');

const ORG = 'org-a';
const SITE_PAGE = 'https://reizen.test/hadj/{season}/pakket';
const OUR_LINK = 'https://app.rihlaah.test/hadj/reizen-al-noor/hadj-2027/pakket?token=tok';

function site(overrides: Record<string, unknown> = {}) {
  return {
    organization_id: ORG,
    integration_mode: 'api',
    status: 'active',
    hajj_package_url: SITE_PAGE,
    ...overrides,
  };
}

function linkWith(sites: Record<string, unknown>[], token = 'tok') {
  mocks.db = createFakeDb({ sites, organizations: [{ id: ORG, slug: 'reizen-al-noor' }] });
  return hajjPackageLink({ organizationId: ORG, seasonSlug: 'hadj-2027', token });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test/');
});
afterEach(() => vi.unstubAllEnvs());

describe('hajjPackageLink', () => {
  it("links an active API website's own page with the season filled in", async () => {
    expect(await linkWith([site()], 'a b&c')).toBe(
      'https://reizen.test/hadj/hadj-2027/pakket?token=a%20b%26c',
    );
  });

  it.each([
    ['no website', []],
    ['an API website without a page', [site({ hajj_package_url: null })]],
    ['a website that went back to reverse proxy', [site({ integration_mode: 'reverse_proxy' })]],
    ['a disabled website', [site({ status: 'disabled' })]],
    ["only another organization's website", [site({ organization_id: 'org-b' })]],
    ['a page without the season', [site({ hajj_package_url: 'https://reizen.test/pakket' })]],
    ['a page that is no web address', [site({ hajj_package_url: 'javascript:{season}' })]],
  ])('links our page for %s', async (_case, sites) => {
    expect(await linkWith(sites)).toBe(OUR_LINK);
  });

  it('links our page and reports it when the website cannot be read', async () => {
    mocks.db = createFakeDb({ organizations: [{ id: ORG, slug: 'reizen-al-noor' }] });
    mocks.db.failing.add('sites');

    const link = await hajjPackageLink({
      organizationId: ORG,
      seasonSlug: 'hadj-2027',
      token: 'tok',
    });

    expect(link).toBe(OUR_LINK);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'hajj.package-link.site-unreadable' }),
    );
    expect(JSON.stringify(mocks.sendAlert.mock.calls)).not.toContain('tok"');
  });

  it('makes no link when the organisation cannot be read', async () => {
    mocks.db = createFakeDb({});

    await expect(
      hajjPackageLink({ organizationId: ORG, seasonSlug: 'hadj-2027', token: 'tok' }),
    ).rejects.toThrow();
  });
});

describe('hajjPackageLink for an organisation with its own domain', () => {
  const OWN_LINK = 'https://boeken.alnoor.test/hadj/hadj-2027/pakket?token=tok';

  beforeEach(() => {
    vi.stubEnv(
      'BOOKING_CUSTOM_DOMAINS',
      'boeken.ander.test=andere-reizen,boeken.alnoor.test=reizen-al-noor',
    );
  });

  it('still links the page of an API website first', async () => {
    expect(await linkWith([site()])).toBe('https://reizen.test/hadj/hadj-2027/pakket?token=tok');
  });

  it.each([
    ['no website', []],
    ['a reverse proxy website', [site({ integration_mode: 'reverse_proxy' })]],
    ['an API website without a page', [site({ hajj_package_url: null })]],
  ])('links our page on that domain for %s', async (_case, sites) => {
    expect(await linkWith(sites)).toBe(OWN_LINK);
  });

  it('links our page on that domain when the website cannot be read', async () => {
    mocks.db = createFakeDb({ organizations: [{ id: ORG, slug: 'reizen-al-noor' }] });
    mocks.db.failing.add('sites');

    await expect(
      hajjPackageLink({ organizationId: ORG, seasonSlug: 'hadj-2027', token: 'tok' }),
    ).resolves.toBe(OWN_LINK);
  });

  it("never links another organisation's domain", async () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'boeken.ander.test=andere-reizen');

    expect(await linkWith([])).toBe(OUR_LINK);
  });
});

// Card #764: the page of the season itself, for the mail about the prices.
describe('hajjSeasonLink', () => {
  const linkOf = (sites: Record<string, unknown>[]) => {
    mocks.db = createFakeDb({ sites, organizations: [{ id: ORG, slug: 'reizen-al-noor' }] });
    return hajjSeasonLink({ organizationId: ORG, seasonSlug: 'hadj-2027' });
  };

  it.each([
    ['the website that shows the season', [site()], 'https://reizen.test/hadj/hadj-2027'],
    ['our page without one', [], 'https://app.rihlaah.test/hadj/reizen-al-noor/hadj-2027'],
  ])('links %s', async (_case, sites, link) => {
    expect(await linkOf(sites)).toBe(link);
  });
});
