// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #838: which passport-update page a mail links to. One rule for every mail; these tests are
// its specification.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null, sendAlert: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { passportUpdateLink } = await import('@/lib/services/pilgrim/passport-update-page-link');

const ORG = 'org-a';
const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const PAGE = 'https://reizen.test/paspoort-bijwerken';
const OWN_LINK = `${PAGE}#token=${TOKEN}`;
const OUR_LINK = `https://app.rihlaah.test/pelgrim/update-passport?token=${TOKEN}`;
const ACTIVE_APP = 'organization_active_app_id';

function site(overrides: Record<string, unknown> = {}) {
  return {
    organization_id: ORG,
    integration_mode: 'api',
    status: 'active',
    passport_update_url: PAGE,
    ...overrides,
  };
}

function seed(sites: Record<string, unknown>[], activeApp: string | null = 'demotravel') {
  mocks.db = createFakeDb({ sites });
  mocks.db.rpcResults[ACTIVE_APP] = activeApp;
}

function link() {
  return passportUpdateLink({ organizationId: ORG, token: TOKEN });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test');
});
afterEach(() => vi.unstubAllEnvs());

describe('passportUpdateLink', () => {
  it("links the company's own page, with the token as a fragment", async () => {
    seed([site()]);
    expect(await link()).toBe(OWN_LINK);
  });

  it('links our page while the company has no active app, also with a page filled in', async () => {
    seed([site()], null);
    expect(await link()).toBe(OUR_LINK);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });

  it.each([
    ['no website', []],
    ['a website without a page', [site({ passport_update_url: null })]],
    ['a website in reverse-proxy mode', [site({ integration_mode: 'reverse_proxy' })]],
    ['a disabled website', [site({ status: 'disabled' })]],
    ["only another company's website", [site({ organization_id: 'org-b' })]],
  ])('links our page for %s', async (_case, sites) => {
    seed(sites);
    expect(await link()).toBe(OUR_LINK);
  });

  it('finds the page next to a website without one', async () => {
    seed([site({ passport_update_url: null }), site()]);
    expect(await link()).toBe(OWN_LINK);
  });

  it.each([
    ['the websites', (db: FakeDb) => db.failing.add('sites')],
    [
      'the app',
      (db: FakeDb) => (db.rpcErrors[ACTIVE_APP] = { code: 'XX000', message: 'read failed' }),
    ],
  ])('links our page with an alert, without the token, when %s fail', async (_case, breakIt) => {
    seed([site()]);
    breakIt(mocks.db!);

    expect(await link()).toBe(OUR_LINK);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'P3',
        eventKey: 'pilgrim.passport-update-link.site-unreadable',
        organizationId: ORG,
      }),
    );
    expect(JSON.stringify(mocks.sendAlert.mock.calls)).not.toContain(TOKEN);
  });

  it('falls back to the production host without NEXT_PUBLIC_SITE_URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    seed([], null);
    expect(await link()).toBe(`https://app.rihlaah.com/pelgrim/update-passport?token=${TOKEN}`);
  });
});
