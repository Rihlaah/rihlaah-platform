import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';

// Card #860: POST /api/public/hajj/[org]/[season]/potentials with a mocked gate, rate limit and
// repository.

const mocks = vi.hoisted(() => ({
  loadPublishedHajjSeason: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  hajjPotentialExists: vi.fn(),
  saveHajjPotential: vi.fn(),
  eraseHajjPotential: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: mocks.loadPublishedHajjSeason,
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({
  readPublicPageLocaleFacts: async () => ({ forceDutch: false, organizationDefault: null }),
}));
vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => ({
  hajjPotentialExists: mocks.hajjPotentialExists,
  saveHajjPotential: mocks.saveHajjPotential,
  eraseHajjPotential: mocks.eraseHajjPotential,
}));

const route = await import('@/app/api/public/hajj/[org]/[season]/potentials/route');

const TOKEN = 'a1'.repeat(24);
const PARAMS = { params: Promise.resolve({ org: 'umrah-travel', season: '2027' }) };
const SAVE = { token: TOKEN, revision: 1, fields: { first_name: 'Anass' } };
const ALLOWED = { allowed: true, retryAfterSeconds: 0 };

function post(body: string) {
  return route.POST(
    new NextRequest('https://app.test/api/public/hajj/umrah-travel/2027/potentials', {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8', 'x-forwarded-for': '203.0.113.9' },
      body,
    }),
    PARAMS,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadPublishedHajjSeason.mockResolvedValue({
    organization: { id: 'org-1' },
    season: { id: 'season-1' },
    registrationState: 'open',
  });
  mocks.consumeSharedRateLimit.mockResolvedValue(ALLOWED);
  mocks.hajjPotentialExists.mockResolvedValue(false);
  mocks.saveHajjPotential.mockResolvedValue('saved');
});
afterEach(() => vi.restoreAllMocks());

describe('POST hajj potentials', () => {
  it('stores a beacon body in the season of the path and answers 204 without a body', async () => {
    const response = await post(JSON.stringify(SAVE));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(mocks.saveHajjPotential).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: 'season-1', tokenHash: hashDraftToken(TOKEN) }),
    );
    expect(mocks.consumeSharedRateLimit.mock.calls.map(([input]) => input)).toEqual([
      expect.objectContaining({ bucket: 'hajj-potentials', limit: 3000 }),
      expect.objectContaining({ bucket: 'hajj-potentials-new', limit: 100 }),
    ]);
  });

  it('erases', async () => {
    expect((await post(JSON.stringify({ token: TOKEN, erase: true }))).status).toBe(204);
    expect(mocks.eraseHajjPotential).toHaveBeenCalledOnce();
  });

  it('answers 404 for an unknown season and 400 for a body that is not JSON', async () => {
    expect((await post('not json')).status).toBe(400);
    mocks.loadPublishedHajjSeason.mockResolvedValue(null);
    expect((await post(JSON.stringify(SAVE))).status).toBe(404);
  });

  it.each([
    ['every save', [{ allowed: false, retryAfterSeconds: 30 }]],
    ['a new entry', [ALLOWED, { allowed: false, retryAfterSeconds: 30 }]],
  ])('answers 429 when %s is over the limit', async (_label, decisions) => {
    decisions.forEach((decision) => mocks.consumeSharedRateLimit.mockResolvedValueOnce(decision));
    const response = await post(JSON.stringify(SAVE));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('30');
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
  });

  it('answers 500 and logs nothing the visitor typed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.saveHajjPotential.mockRejectedValue(new Error('rpc_save_hajj_potential failed (XX000)'));
    expect((await post(JSON.stringify(SAVE))).status).toBe(500);
    const logged = log.mock.calls.flat().map(String).join(' ');
    expect(logged).toContain('rpc_save_hajj_potential');
    expect(logged).not.toMatch(new RegExp(`Anass|${TOKEN}`));
  });
});
