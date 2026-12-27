// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { hajjSeason, hajjTables, SEASON_ID, SEASON_SLUG } from './hajj-fixtures';
import { ORG_ID, segment, SITE_ID, siteRequest } from './site-fixtures';

// Card #763: the link for another device and the price updates, over the site API and on the
// public page. Both only while the season has the feature on.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  sendHajjProgressLink: vi.fn(),
  addHajjPriceSubscription: vi.fn(),
  raiseOrgAlert: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/email/hajj-progress-link', () => ({
  sendHajjProgressLink: mocks.sendHajjProgressLink,
}));
vi.mock('@/lib/repositories/hajj-price-subscription-repository', () => ({
  addHajjPriceSubscription: mocks.addHajjPriceSubscription,
}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: mocks.raiseOrgAlert }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ branding: { companyName: 'Demo Travel' } }),
}));

const siteLink = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/progress-link/route');
const sitePrices = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/price-updates/route');

const EMAIL = 'Fatima@Example.com';

function useFeatures(features: Record<string, unknown>) {
  mocks.db = createFakeDb(hajjTables({ seasons: [hajjSeason({ features })] }));
}

function post(route: typeof siteLink, name: string, body: unknown) {
  return route.POST(
    siteRequest(`/hajj/seasons/${SEASON_SLUG}/${name}`, { method: 'POST', body }),
    segment({ seasonSlug: SEASON_SLUG }),
  );
}

const askLink = (body: unknown) => post(siteLink, 'progress-link', body);
const askPrices = (body: unknown) => post(sitePrices, 'price-updates', body);

beforeEach(() => {
  vi.clearAllMocks();
  useFeatures({ device: true, updates: true });
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.sendHajjProgressLink.mockResolvedValue({ success: true });
  mocks.addHajjPriceSubscription.mockResolvedValue(true);
});

describe('POST /hajj/seasons/{seasonSlug}/progress-link', () => {
  it('mails the season page of the site with the progress in the hash', async () => {
    const response = await askLink({
      email: EMAIL,
      progress: '4.1-2-3',
      base_url: 'https://test.demotravel.nl/hadj/hadj-2027',
    });

    expect(response.status).toBe(200);
    expect(mocks.sendHajjProgressLink).toHaveBeenCalledWith({
      to: 'fatima@example.com',
      organizationId: ORG_ID,
      props: expect.objectContaining({
        progressUrl: 'https://test.demotravel.nl/hadj/hadj-2027#verder=4.1-2-3',
      }),
    });
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-progress-link`, limit: 5 }),
    );
  });

  it.each([
    ['a wrong address', { email: 'fatima', progress: '1.' }],
    ['progress that is not a step code', { email: EMAIL, progress: '1.<script>' }],
  ])('answers 422 for %s and mails nothing', async (_label, body) => {
    expect((await askLink(body)).status).toBe(422);
    expect(mocks.sendHajjProgressLink).not.toHaveBeenCalled();
  });

  it('refuses a page that is not on the site', async () => {
    const response = await askLink({
      email: EMAIL,
      progress: '1.',
      base_url: 'https://evil.example/hadj',
    });

    expect(response.status).toBe(400);
    expect(mocks.sendHajjProgressLink).not.toHaveBeenCalled();
  });

  it('answers 404 while the feature is off', async () => {
    useFeatures({});

    expect((await askLink({ email: EMAIL, progress: '1.' })).status).toBe(404);
  });

  it('says so when the mail could not be sent', async () => {
    mocks.sendHajjProgressLink.mockResolvedValue({ success: false });

    expect((await askLink({ email: EMAIL, progress: '1.' })).status).toBe(500);
  });
});

describe('POST /hajj/seasons/{seasonSlug}/price-updates', () => {
  it('keeps the address without an alert for the organizer', async () => {
    expect((await askPrices({ email: EMAIL })).status).toBe(200);
    mocks.addHajjPriceSubscription.mockResolvedValue(false);
    expect((await askPrices({ email: EMAIL })).status).toBe(200);

    expect(mocks.addHajjPriceSubscription).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      seasonId: SEASON_ID,
      email: 'fatima@example.com',
    });
    expect(mocks.raiseOrgAlert).not.toHaveBeenCalled();
  });

  it('answers 404 while the feature is off', async () => {
    useFeatures({ device: true });

    expect((await askPrices({ email: EMAIL })).status).toBe(404);
    expect(mocks.addHajjPriceSubscription).not.toHaveBeenCalled();
  });

  it('keeps nothing for a filled honeypot or too many requests', async () => {
    expect((await askPrices({ email: EMAIL, website: 'spam' })).status).toBe(200);
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
    expect((await askPrices({ email: EMAIL })).status).toBe(429);
    expect(mocks.addHajjPriceSubscription).not.toHaveBeenCalled();
  });
});
