// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { hajjSeason, hajjTables, SEASON_SLUG } from './hajj-fixtures';
import { segment, siteRequest } from './site-fixtures';

// Card #756: GET /hajj/seasons and GET /hajj/seasons/{slug} read only the published seasons of
// the key's organization, and only when its Hajj module is on.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { GET: listSeasons } = await import('@/app/api/sites/v1/hajj/seasons/route');
const { GET: getSeason } = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/route');

function detail(slug = SEASON_SLUG, query = '') {
  return getSeason(siteRequest(`/hajj/seasons/${slug}${query}`), segment({ seasonSlug: slug }));
}

beforeEach(() => {
  mocks.db = createFakeDb(hajjTables());
});

describe('GET /api/sites/v1/hajj/seasons', () => {
  it('lists the published seasons of the key organization only', async () => {
    const response = await listSeasons(siteRequest('/hajj/seasons'), segment({}));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      seasons: [
        {
          slug: SEASON_SLUG,
          label: 'Hadj mei 2027',
          hijri_year: 1448,
          expected_start_date: '2027-05-14',
          expected_end_date: '2027-05-30',
          registration_opens_at: null,
          registration_closes_at: null,
          registration_state: 'open',
        },
      ],
    });
  });

  it('answers the registration window state of each season', async () => {
    mocks.db = createFakeDb(
      hajjTables({ seasons: [hajjSeason({ registration_closes_at: '2001-01-01T00:00:00Z' })] }),
    );

    const body = await (await listSeasons(siteRequest('/hajj/seasons'), segment({}))).json();

    expect(body.seasons[0].registration_state).toBe('closed');
  });

  it('answers 404 NOT_FOUND when the organization has no Hajj module', async () => {
    mocks.db = createFakeDb(hajjTables({ hajjEnabled: false }));

    const response = await listSeasons(siteRequest('/hajj/seasons'), segment({}));

    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe('NOT_FOUND');
  });
});

describe('GET /api/sites/v1/hajj/seasons/{seasonSlug}', () => {
  it('answers the public season view with neutral paths without base_url', async () => {
    const response = await detail();

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.organization).toEqual({
      name: 'Demo Travel',
      email: 'info@demo.test',
      phone: null,
      template: null,
    });
    expect(body.season).toMatchObject({
      slug: SEASON_SLUG,
      registration_state: 'open',
      max_persons: 10,
      whatsapp_number: '+31600000000',
      saudi_partner_names: ['Partner A'],
    });
    expect(body.base_path).toBe(`/hadj/${SEASON_SLUG}`);
    expect(body.season_url).toBeNull();
    expect(body.steps.length).toBeGreaterThan(0);
    expect(body.content.hero_title.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toMatch(/dddddddd|organization_id|"id"/);
  });

  it('builds the paths from a base_url of the site', async () => {
    const body = await (
      await detail(SEASON_SLUG, '?base_url=https://test.demotravel.nl/hadj/2027/')
    ).json();

    expect(body.base_path).toBe('/hadj/2027');
    expect(body.season_url).toBe('https://test.demotravel.nl/hadj/2027');
  });

  it.each([
    ['another host', '?base_url=https://evil.example/hadj'],
    ['a query in the base_url', '?base_url=https%3A%2F%2Ftest.demotravel.nl%2Fhadj%3Fx%3D1'],
    ['an unknown parameter', '?preview=1'],
  ])('refuses %s with 400 VALIDATION_FAILED', async (_label, query) => {
    const response = await detail(SEASON_SLUG, query);

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('VALIDATION_FAILED');
  });

  it.each([
    ['a season of another organization', 'other-season'],
    ['a draft season', 'concept'],
    ['an archived season', 'hadj-2026'],
    ['an unknown slug', 'nope'],
  ])('answers 404 NOT_FOUND for %s', async (_label, slug) => {
    const response = await detail(slug);

    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe('NOT_FOUND');
  });

  it('answers 404 when the organization has no Hajj module', async () => {
    mocks.db = createFakeDb(hajjTables({ hajjEnabled: false }));

    expect((await detail()).status).toBe(404);
  });
});
