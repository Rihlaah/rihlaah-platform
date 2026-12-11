import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requirePublicHajjSeason } from '@/lib/services/hajj/require-public-season';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #683 finding 2026-12-11: an old month URL (hadj-mei-2027) redirects to the season's
// current URL (hadj-2027); anything else that is not found stays a 404.
const mocks = vi.hoisted(() => ({
  getPublicHajjSeason: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  permanentRedirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  permanentRedirect: mocks.permanentRedirect,
}));
vi.mock('@/lib/services/hajj/public-season-service', () => ({
  getPublicHajjSeason: mocks.getPublicHajjSeason,
}));

const VIEW = { basePath: '/hadj/umrah-travel/hadj-2027' } as PublicHajjSeasonView;

function seasonsBySlug(slugs: Record<string, PublicHajjSeasonView>) {
  mocks.getPublicHajjSeason.mockImplementation(
    async (_org: string, slug: string) => slugs[slug] ?? null,
  );
}

function open(seasonSlug: string) {
  return requirePublicHajjSeason(Promise.resolve({ orgSlug: 'umrah-travel', seasonSlug }));
}

describe('requirePublicHajjSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the season of the current slug', async () => {
    seasonsBySlug({ 'hadj-2027': VIEW });

    await expect(open('hadj-2027')).resolves.toBe(VIEW);
  });

  it('redirects an old month slug to the current URL', async () => {
    seasonsBySlug({ 'hadj-2027': VIEW });

    await expect(open('hadj-mei-2027')).rejects.toThrow('REDIRECT /hadj/umrah-travel/hadj-2027');
  });

  it('is a 404 when the slug without month has no visible season either', async () => {
    seasonsBySlug({});

    await expect(open('hadj-mei-2027')).rejects.toThrow('NOT_FOUND');
    expect(mocks.permanentRedirect).not.toHaveBeenCalled();
  });

  it('is a 404 for an unknown slug without a month', async () => {
    seasonsBySlug({});

    await expect(open('hadj-2030')).rejects.toThrow('NOT_FOUND');
    expect(mocks.getPublicHajjSeason).toHaveBeenCalledTimes(1);
  });
});
