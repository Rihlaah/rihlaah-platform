// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #687: POST /api/public/hajj/[org]/[season]/events with a mocked gate, rate limit and repository.

const mocks = vi.hoisted(() => ({
  loadPublishedHajjSeason: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  insertHajjAnalyticsEvents: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: mocks.loadPublishedHajjSeason,
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({
  // Card #703: no organisation lookup here; a request without a language signal is Dutch.
  readPublicPageLocaleFacts: async () => ({ forceDutch: false, organizationDefault: null }),
}));
vi.mock('@/lib/repositories/hajj-analytics-events-repository', () => ({
  insertHajjAnalyticsEvents: mocks.insertHajjAnalyticsEvents,
}));

const route = await import('@/app/api/public/hajj/[org]/[season]/events/route');

const URL_UNDER_TEST = 'https://app.test/api/public/hajj/umrah-travel/2027/events';
const PARAMS = { params: Promise.resolve({ org: 'umrah-travel', season: '2027' }) };
const VISITOR_ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';
const SESSION_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    visitorId: VISITOR_ID,
    sessionId: SESSION_ID,
    deviceType: 'mobile',
    source: 'whatsapp',
    events: [{ type: 'step_view', stepKey: 'aanmelden' }, { type: 'faq_open', target: 'q2' }],
    ...overrides,
  };
}

function post(body: unknown, raw?: string) {
  return route.POST(
    new NextRequest(URL_UNDER_TEST, {
      method: 'POST',
      headers: { 'content-type': 'text/plain', 'x-forwarded-for': '203.0.113.9' },
      body: raw ?? JSON.stringify(body),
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
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.insertHajjAnalyticsEvents.mockResolvedValue(true);
});

describe('POST hajj analytics events', () => {
  it('answers 204 and hands rows with org and season from the gate to the repository', async () => {
    const response = await post(validBody());
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(mocks.insertHajjAnalyticsEvents).toHaveBeenCalledWith([
      {
        organization_id: 'org-1',
        season_id: 'season-1',
        visitor_id: VISITOR_ID,
        session_id: SESSION_ID,
        event_type: 'step_view',
        step_key: 'aanmelden',
        target: null,
        device_type: 'mobile',
        source: 'whatsapp',
      },
      expect.objectContaining({ event_type: 'faq_open', step_key: null, target: 'q2' }),
    ]);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'hajj-events', limit: 3000 }),
    );
  });

  it('never takes organization or season from the body', async () => {
    const response = await post(validBody({ organization_id: 'evil', seasonId: 'evil' }));
    expect(response.status).toBe(400);
    expect(mocks.insertHajjAnalyticsEvents).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown or unpublished season', async () => {
    mocks.loadPublishedHajjSeason.mockResolvedValue(null);
    const response = await post(validBody());
    expect(response.status).toBe(404);
    expect(mocks.insertHajjAnalyticsEvents).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown event type', validBody({ events: [{ type: 'nope' }] })],
    ['no events', validBody({ events: [] })],
    ['an extra key', validBody({ email: 'a@b.nl' })],
  ])('answers 400 INVALID for %s', async (_label, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID' });
    expect(mocks.insertHajjAnalyticsEvents).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    expect((await post(null, 'not json')).status).toBe(400);
  });

  it('answers 429 when rate limited', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 });
    const response = await post(validBody());
    expect(response.status).toBe(429);
    expect(mocks.insertHajjAnalyticsEvents).not.toHaveBeenCalled();
  });

  it('answers 500 when the insert fails, so monitoring sees it', async () => {
    mocks.insertHajjAnalyticsEvents.mockResolvedValue(false);
    expect((await post(validBody())).status).toBe(500);
  });
});
