// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #756: Rihlaah hosts no public booking or Hajj pages for an organization whose website
// runs on the site API. The rule is decided in one place; these tests are its specification.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { arePublicPagesOff, publicPagesAreOffFor } =
  await import('@/lib/services/sites/public-pages-rule');

const ORG = 'org-a';
const OTHER_ORG = 'org-b';

function site(integrationMode: string, status = 'active', organizationId = ORG) {
  return { organization_id: organizationId, integration_mode: integrationMode, status };
}

describe('publicPagesAreOffFor (the rule)', () => {
  it('keeps the pages on for an organization without a site', () => {
    expect(publicPagesAreOffFor([])).toBe(false);
  });

  it('turns the pages off for an active API site', () => {
    expect(publicPagesAreOffFor([site('api')])).toBe(true);
  });

  it('keeps the pages on for a reverse-proxy site: its website still shows our pages', () => {
    expect(publicPagesAreOffFor([site('reverse_proxy')])).toBe(false);
  });

  it('keeps the pages on when an active reverse-proxy site exists next to the API site', () => {
    expect(publicPagesAreOffFor([site('api'), site('reverse_proxy')])).toBe(false);
  });

  it('keeps the pages on for an API site that is not active', () => {
    expect(publicPagesAreOffFor([site('api', 'disabled')])).toBe(false);
  });

  it('ignores an inactive reverse-proxy site next to an active API site', () => {
    expect(publicPagesAreOffFor([site('api'), site('reverse_proxy', 'disabled')])).toBe(true);
  });

  it('keeps the pages on for a mode this rule does not know', () => {
    expect(publicPagesAreOffFor([site('something_new')])).toBe(false);
  });
});

describe('arePublicPagesOff (reads the sites of the organization)', () => {
  beforeEach(() => {
    mocks.db = createFakeDb({ sites: [] });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('is off for an organization with one active API site', async () => {
    mocks.db = createFakeDb({ sites: [site('api')] });

    expect(await arePublicPagesOff(ORG)).toBe(true);
  });

  it('is on for an organization without sites', async () => {
    expect(await arePublicPagesOff(ORG)).toBe(false);
  });

  it('is on while an active reverse-proxy site exists', async () => {
    mocks.db = createFakeDb({ sites: [site('api'), site('reverse_proxy')] });

    expect(await arePublicPagesOff(ORG)).toBe(false);
  });

  it('looks only at the sites of the organization asked about', async () => {
    mocks.db = createFakeDb({ sites: [site('api', 'active', OTHER_ORG)] });

    expect(await arePublicPagesOff(ORG)).toBe(false);
    expect(await arePublicPagesOff(OTHER_ORG)).toBe(true);
  });

  it('reads only the two columns the rule needs, never the site name or its URLs', async () => {
    await arePublicPagesOff(ORG);

    expect(mocks.db?.selects).toEqual([{ table: 'sites', columns: 'integration_mode, status' }]);
  });

  it('keeps the pages on, and logs, when the sites cannot be read', async () => {
    mocks.db = createFakeDb({ sites: [site('api')] });
    mocks.db.failing.add('sites');

    expect(await arePublicPagesOff(ORG)).toBe(false);
    expect(console.error).toHaveBeenCalled();
  });
});
