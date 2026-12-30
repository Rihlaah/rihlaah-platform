import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { hajjSeason, hajjTables, SEASON_ID, SEASON_SLUG } from './hajj-fixtures';
import { segment, SITE_ID, siteRequest } from './site-fixtures';

// Card #860: the potentials endpoint of the site API, inside the season of the path and the
// organization of the key.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  hajjPotentialExists: vi.fn(),
  saveHajjPotential: vi.fn(),
  eraseHajjPotential: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => ({
  hajjPotentialExists: mocks.hajjPotentialExists,
  saveHajjPotential: mocks.saveHajjPotential,
  eraseHajjPotential: mocks.eraseHajjPotential,
}));

const potentials = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/potentials/route');

const TOKEN = 'a1'.repeat(24);
const SAVE = { token: TOKEN, revision: 1, fields: { first_name: 'Anass' } };

function post(body: unknown = SAVE, slug = SEASON_SLUG) {
  return potentials.POST(
    siteRequest(`/hajj/seasons/${slug}/potentials`, { method: 'POST', body }),
    segment({ seasonSlug: slug }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.db = createFakeDb(hajjTables());
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.hajjPotentialExists.mockResolvedValue(false);
  mocks.saveHajjPotential.mockResolvedValue('saved');
});

describe('POST /hajj/seasons/{seasonSlug}/potentials', () => {
  it('saves in the season of the key organization, with the limits of the site', async () => {
    const response = await post();
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(mocks.saveHajjPotential).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: SEASON_ID, tokenHash: hashDraftToken(TOKEN) }),
    );
    expect(mocks.consumeSharedRateLimit.mock.calls.map(([input]) => input)).toEqual([
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-potentials`, limit: 600 }),
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-potentials-new`, limit: 20 }),
    ]);
  });

  it('erases', async () => {
    expect((await post({ token: TOKEN, erase: true })).status).toBe(204);
    expect(mocks.eraseHajjPotential).toHaveBeenCalledOnce();
  });

  it.each([
    ['a season of another organization', 'other-season'],
    ['a season that is not published', 'concept'],
  ])('answers 404 for %s', async (_label, slug) => {
    expect((await post(SAVE, slug)).status).toBe(404);
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
  });

  it('answers 422 CLOSED outside the registration window', async () => {
    const seasons = [hajjSeason({ registration_closes_at: '2001-01-01T00:00:00Z' })];
    mocks.db = createFakeDb(hajjTables({ seasons }));
    const response = await post();
    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('CLOSED');
  });

  it('answers 429 over the limit', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
    expect((await post()).status).toBe(429);
  });
});
