// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Which complete-profile page a mail links to. One rule for every mail; these tests are its
// specification.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null, sendAlert: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { completeProfileLink } = await import('@/lib/services/booking/complete-profile-link');

const ORG = 'org-a';
const PAGE = 'https://reizen.test/gegevens-aanvullen';
const OUR_LINK = 'https://app.rihlaah.test/booking/complete-profile?token=tok';

function site(overrides: Record<string, unknown> = {}) {
  return {
    organization_id: ORG,
    integration_mode: 'api',
    status: 'active',
    complete_profile_url: PAGE,
    ...overrides,
  };
}

function linkWith(sites: Record<string, unknown>[], token = 'tok') {
  mocks.db = createFakeDb({ sites });
  return completeProfileLink({ organizationId: ORG, token });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test');
});
afterEach(() => vi.unstubAllEnvs());

describe('completeProfileLink', () => {
  it("links an active API website's own page", async () => {
    expect(await linkWith([site()])).toBe(`${PAGE}?token=tok`);
  });

  it.each([
    ['no website', []],
    ['an API website without a page', [site({ complete_profile_url: null })]],
    ['a website that went back to reverse proxy', [site({ integration_mode: 'reverse_proxy' })]],
    ['a disabled website', [site({ status: 'disabled' })]],
    ["only another organization's website", [site({ organization_id: 'org-b' })]],
  ])('links our page for %s', async (_case, sites) => {
    expect(await linkWith(sites)).toBe(OUR_LINK);
  });

  it('finds the page next to a website without one', async () => {
    expect(await linkWith([site({ complete_profile_url: null }), site()])).toBe(
      `${PAGE}?token=tok`,
    );
  });

  it('links our page and raises an alert when the websites cannot be read', async () => {
    mocks.db = createFakeDb({ sites: [site()] });
    mocks.db.failing.add('sites');

    expect(await completeProfileLink({ organizationId: ORG, token: 'tok' })).toBe(OUR_LINK);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.sendAlert.mock.calls)).not.toContain('tok"');
  });

  it('encodes the token', async () => {
    expect(await linkWith([site()], 'a&b=c')).toBe(`${PAGE}?token=a%26b%3Dc`);
  });
});
