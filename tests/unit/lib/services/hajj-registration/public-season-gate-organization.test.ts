// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #756: the site API resolves a Hajj season inside the organization of its key, never
// through an organization slug. Same rules as the slug gate: active organization with the
// module on, published season only.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const gate = await import('@/lib/services/hajj-registration/public-season-gate');
const repository = await import('@/lib/repositories/hajj-season-repository');

const NOW = new Date('2027-01-15T12:00:00Z');

function season(overrides: Record<string, unknown> = {}) {
  return {
    id: 'season-1',
    organization_id: 'org-a',
    slug: 'hadj-2027',
    label: 'Hadj',
    status: 'published',
    expected_start_date: '2027-05-20',
    registration_opens_at: null,
    registration_closes_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.db = createFakeDb({
    organizations: [
      { id: 'org-a', slug: 'org-a', status: 'active', hajj_enabled: true },
      { id: 'org-off', slug: 'org-off', status: 'active', hajj_enabled: false },
    ],
    hajj_seasons: [
      season(),
      season({ id: 'season-b', organization_id: 'org-b' }),
      season({ id: 'season-draft', slug: 'concept', status: 'draft' }),
      season({ id: 'season-old', slug: 'hadj-2026', status: 'archived' }),
      season({ id: 'season-off', organization_id: 'org-off' }),
    ],
  });
});

describe('loadPublishedHajjSeasonOfOrganization', () => {
  it('finds the published season of the organization by its exact slug', async () => {
    const found = await gate.loadPublishedHajjSeasonOfOrganization('org-a', 'hadj-2027', NOW);

    expect(found?.season.id).toBe('season-1');
    expect(found?.organization.id).toBe('org-a');
    expect(found?.registrationState).toBe('open');
  });

  it.each([
    ['a season of another organization', 'org-b', 'hadj-2027'],
    ['a draft season', 'org-a', 'concept'],
    ['an archived season', 'org-a', 'hadj-2026'],
    ['an organization without the Hajj module', 'org-off', 'hadj-2027'],
    ['an empty slug', 'org-a', ''],
  ])('answers null for %s', async (_label, organizationId, slug) => {
    expect(await gate.loadPublishedHajjSeasonOfOrganization(organizationId, slug, NOW)).toBeNull();
  });
});

describe('findPublishedHajjSeasons', () => {
  it('lists only the published seasons of the organization', async () => {
    const seasons = await repository.findPublishedHajjSeasons('org-a');

    expect(seasons.map((row) => row.id)).toEqual(['season-1']);
  });
});
