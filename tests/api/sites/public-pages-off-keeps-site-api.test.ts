// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { hajjTables, SEASON_SLUG } from './hajj-fixtures';
import { ORG_ID, segment, SITE_ID, siteRequest } from './site-fixtures';

// Card #756: the organization whose website runs on the site API has no Rihlaah public pages,
// and its site API keeps answering. One database stands behind both, the way it does in
// production: the same organization, the same published season.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { arePublicPagesOff } = await import('@/lib/services/sites/public-pages-rule');
const { loadPublishedHajjSeason } =
  await import('@/lib/services/hajj-registration/public-season-gate');
const { GET: getSiteSeason } = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/route');

const ORGANIZATION_SLUG = 'demo-travel';

function reverseProxySite() {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    organization_id: ORG_ID,
    name: 'DemoTravel proxy',
    integration_mode: 'reverse_proxy',
    base_urls: ['https://proxy.demotravel.nl'],
    status: 'active',
  };
}

function siteSeason() {
  return getSiteSeason(
    siteRequest(`/hajj/seasons/${SEASON_SLUG}`),
    segment({ seasonSlug: SEASON_SLUG }),
  );
}

beforeEach(() => {
  mocks.db = createFakeDb(hajjTables());
});

describe('an organization with one active API website', () => {
  it('has no public pages', async () => {
    expect(await arePublicPagesOff(ORG_ID)).toBe(true);
  });

  it('has no public Hajj season, although the season is published', async () => {
    expect(await loadPublishedHajjSeason(ORGANIZATION_SLUG, SEASON_SLUG)).toBeNull();
  });

  it('still gets the season from the site API, for the same organization', async () => {
    const response = await siteSeason();

    expect(response.status).toBe(200);
    expect((await response.json()).season).toMatchObject({ slug: SEASON_SLUG });
  });
});

describe('an organization with an API website and a reverse-proxy website', () => {
  beforeEach(() => {
    const tables = hajjTables();
    mocks.db = createFakeDb({ ...tables, sites: [...tables.sites, reverseProxySite()] });
  });

  it('keeps its public pages', async () => {
    expect(await arePublicPagesOff(ORG_ID)).toBe(false);
    expect(await loadPublishedHajjSeason(ORGANIZATION_SLUG, SEASON_SLUG)).toMatchObject({
      season: { slug: SEASON_SLUG },
    });
  });

  it('keeps the site API as well', async () => {
    expect((await siteSeason()).status).toBe(200);
  });
});

describe('an organization whose API website was switched off', () => {
  it('has its public pages back from the next request on', async () => {
    const tables = hajjTables();
    mocks.db = createFakeDb({
      ...tables,
      sites: tables.sites.map((site) => ({ ...site, id: SITE_ID, status: 'disabled' })),
    });

    expect(await arePublicPagesOff(ORG_ID)).toBe(false);
    expect(await loadPublishedHajjSeason(ORGANIZATION_SLUG, SEASON_SLUG)).not.toBeNull();
  });
});
