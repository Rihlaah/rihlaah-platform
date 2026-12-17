// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hajjShortPayload } from '../../stubs/hajj-registration-payload';

// Card #756: the public Hajj API of an organization whose website runs on the site API answers
// exactly like a season that does not exist (404 NOT_FOUND). The routes run for real here; only
// the database reads, the rate limit and the services behind the gate are replaced.

const mocks = vi.hoisted(() => ({
  arePublicPagesOff: vi.fn(),
  findHajjOrganizationBySlug: vi.fn(),
  findHajjSeasonBySlug: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  createHajjDraft: vi.fn(),
  submitHajjRegistration: vi.fn(),
  insertHajjAnalyticsEvents: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
}));

vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationBySlug: mocks.findHajjOrganizationBySlug,
  findHajjSeasonBySlug: mocks.findHajjSeasonBySlug,
  findHajjOrganizationById: vi.fn(),
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({
  readPublicPageLocaleFacts: async () => ({ forceDutch: false, organizationDefault: null }),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-registration/draft-service', () => ({
  createHajjDraft: mocks.createHajjDraft,
  isUsableHajjDraft: vi.fn(),
}));
vi.mock('@/lib/services/hajj-registration/registration-submit-service', () => ({
  submitHajjRegistration: mocks.submitHajjRegistration,
}));
vi.mock('@/lib/services/hajj-registration/registration-notifications', () => ({
  notifyHajjRegistration: vi.fn(),
}));
vi.mock('@/lib/services/hajj-registration/draft-upload-service', () => ({
  uploadHajjDraftDocument: mocks.uploadHajjDraftDocument,
}));
vi.mock('@/lib/repositories/hajj-analytics-events-repository', () => ({
  insertHajjAnalyticsEvents: mocks.insertHajjAnalyticsEvents,
}));

const registrations = await import('@/app/api/public/hajj/[org]/[season]/registrations/route');
const drafts = await import('@/app/api/public/hajj/[org]/[season]/drafts/route');
const events = await import('@/app/api/public/hajj/[org]/[season]/events/route');
const upload = await import('@/app/api/public/hajj/[org]/[season]/drafts/[draftId]/upload/route');

const BASE = 'https://app.test/api/public/hajj/umrah-travel/hadj-2027';
const ORGANIZATION = { id: 'org-1', slug: 'umrah-travel', hajj_enabled: true };
const PUBLISHED_SEASON = {
  id: 'season-1',
  slug: 'hadj-2027',
  status: 'published',
  registration_opens_at: null,
  registration_closes_at: null,
};
const DRAFT_ID = '5d3b1c9e-7f2a-4b8c-9d6e-0a1b2c3d4e5f';

const PARAMS = { params: Promise.resolve({ org: 'umrah-travel', season: 'hadj-2027' }) };
const UPLOAD_PARAMS = {
  params: Promise.resolve({ org: 'umrah-travel', season: 'hadj-2027', draftId: DRAFT_ID }),
};

function post(path: string, body: unknown = {}, headers: Record<string, string> = {}) {
  return new NextRequest(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9', ...headers },
    body: JSON.stringify(body),
  });
}

const CALLS = {
  registrations: () => registrations.POST(post('/registrations', hajjShortPayload()), PARAMS),
  drafts: () => drafts.POST(post('/drafts'), PARAMS),
  events: () => events.POST(post('/events', { events: [] }), PARAMS),
  upload: () =>
    upload.POST(post(`/drafts/${DRAFT_ID}/upload`, {}, { 'x-draft-token': 'token' }), UPLOAD_PARAMS),
};

async function answerOf(call: () => Promise<Response>) {
  const response = await call();
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.arePublicPagesOff.mockResolvedValue(false);
  mocks.findHajjOrganizationBySlug.mockResolvedValue(ORGANIZATION);
  mocks.findHajjSeasonBySlug.mockResolvedValue(PUBLISHED_SEASON);
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.createHajjDraft.mockResolvedValue({ draftId: DRAFT_ID, draftToken: 'token' });
});

describe('the public Hajj API with public pages on', () => {
  it('still creates a draft', async () => {
    const { status } = await answerOf(CALLS.drafts);

    expect(status).toBe(201);
    expect(mocks.createHajjDraft).toHaveBeenCalledOnce();
  });
});

describe.each(Object.entries(CALLS))(
  'the %s route for an organization with public pages off',
  (_name, call) => {
    beforeEach(() => {
      mocks.arePublicPagesOff.mockResolvedValue(true);
    });

    it('answers 404 NOT_FOUND, like a season that does not exist', async () => {
      const gated = await answerOf(call);
      mocks.arePublicPagesOff.mockResolvedValue(false);
      mocks.findHajjSeasonBySlug.mockResolvedValue(null);

      const unknownSeason = await answerOf(call);

      expect(gated.status).toBe(404);
      expect(gated.body).toMatchObject({ code: 'NOT_FOUND' });
      expect(gated).toEqual(unknownSeason);
    });

    it('does nothing: no draft, registration, event or photo is stored', async () => {
      await call();

      expect(mocks.createHajjDraft).not.toHaveBeenCalled();
      expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
      expect(mocks.insertHajjAnalyticsEvents).not.toHaveBeenCalled();
      expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
    });
  },
);
