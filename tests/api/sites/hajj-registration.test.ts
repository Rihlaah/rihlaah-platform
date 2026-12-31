// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HAJJ_DRAFT_TOKEN, hajjShortPayload } from '../../stubs/hajj-registration-payload';
import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  DRAFT_ID,
  FOREIGN_DRAFT_ID,
  hajjSeason,
  hajjTables,
  SEASON_ID,
  SEASON_SLUG,
} from './hajj-fixtures';
import { ORG_ID, segment, SITE_ID, SITE_KEY, siteRequest } from './site-fixtures';

// Card #756: the Hajj write endpoints of the site API reuse the public routes' services, inside
// the season of the path and the organization of the key.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  createHajjDraft: vi.fn(),
  isUsableHajjDraft: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
  submitHajjRegistration: vi.fn(),
  notifyHajjRegistration: vi.fn(),
  recordHajjAnalyticsBatch: vi.fn(),
  linkHajjPotential: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-registration/draft-service', () => ({
  createHajjDraft: mocks.createHajjDraft,
  isUsableHajjDraft: mocks.isUsableHajjDraft,
}));
vi.mock('@/lib/services/hajj-registration/draft-upload-service', () => ({
  uploadHajjDraftDocument: mocks.uploadHajjDraftDocument,
}));
vi.mock('@/lib/services/hajj-registration/registration-submit-service', () => ({
  submitHajjRegistration: mocks.submitHajjRegistration,
}));
vi.mock('@/lib/services/hajj-registration/registration-notifications', () => ({
  notifyHajjRegistration: mocks.notifyHajjRegistration,
}));
vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => ({
  linkHajjPotential: mocks.linkHajjPotential,
}));
vi.mock('@/lib/services/hajj-analytics/hajj-event-ingest', () => ({
  recordHajjAnalyticsBatch: mocks.recordHajjAnalyticsBatch,
}));

const drafts = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/drafts/route');
const upload =
  await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/drafts/[draftId]/upload/route');
const registrations =
  await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/registrations/route');
const events = await import('@/app/api/sites/v1/hajj/seasons/[seasonSlug]/events/route');

const SEASON = { seasonSlug: SEASON_SLUG };

function useSeasons(...seasons: Record<string, unknown>[]) {
  mocks.db = createFakeDb(hajjTables({ seasons }));
}

function register(body: unknown, slug = SEASON_SLUG) {
  return registrations.POST(
    siteRequest(`/hajj/seasons/${slug}/registrations`, { method: 'POST', body }),
    segment({ seasonSlug: slug }),
  );
}

function uploadRequest(
  draftId: string,
  form: Record<string, string | File>,
  token: string | null = HAJJ_DRAFT_TOKEN,
) {
  const data = new FormData();
  for (const [key, value] of Object.entries(form)) {
    data.append(key, value);
  }
  const req = new NextRequest(
    `https://app.rihlaah.test/api/sites/v1/hajj/seasons/${SEASON_SLUG}/drafts/${draftId}/upload`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SITE_KEY}`,
        ...(token === null ? {} : { 'x-draft-token': token }),
        'x-rihlaah-visitor-ip': '203.0.113.7',
      },
      body: data,
    },
  );
  return upload.POST(req, segment({ ...SEASON, draftId }));
}

function photo() {
  return new File([new Uint8Array([1, 2, 3])], 'pasfoto.png', { type: 'image/png' });
}

function eventBatch(overrides: Record<string, unknown> = {}) {
  return {
    visitorId: '11111111-2222-4333-8444-555555555555',
    sessionId: '66666666-7777-4888-8999-aaaaaaaaaaaa',
    deviceType: 'mobile',
    source: 'direct',
    events: [{ type: 'page_view' }],
    ...overrides,
  };
}

beforeEach(() => {
  mocks.db = createFakeDb(hajjTables());
  vi.clearAllMocks();
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.createHajjDraft.mockResolvedValue({ draft_id: DRAFT_ID, draft_token: HAJJ_DRAFT_TOKEN });
  mocks.isUsableHajjDraft.mockResolvedValue(true);
  mocks.uploadHajjDraftDocument.mockResolvedValue({
    ok: true,
    path: `drafts/hajj/${DRAFT_ID}/0/pasfoto_1.png`,
  });
  mocks.submitHajjRegistration.mockResolvedValue({
    kind: 'created',
    registrationId: 'reg-1',
    registrationNumber: 'HAJJ-2027-00042',
  });
  mocks.notifyHajjRegistration.mockResolvedValue(undefined);
  mocks.recordHajjAnalyticsBatch.mockResolvedValue(true);
});

describe('POST /hajj/seasons/{seasonSlug}/drafts', () => {
  it('creates a draft of the season of the key organization', async () => {
    const response = await drafts.POST(
      siteRequest(`/hajj/seasons/${SEASON_SLUG}/drafts`, { method: 'POST', body: {} }),
      segment(SEASON),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ draft_id: DRAFT_ID, draft_token: HAJJ_DRAFT_TOKEN });
    expect(mocks.createHajjDraft).toHaveBeenCalledWith(SEASON_ID);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-drafts`, limit: 20 }),
    );
  });

  it.each([
    ['a season of another organization', 'other-season'],
    ['a draft season', 'concept'],
  ])('answers 404 for %s', async (_label, slug) => {
    const response = await drafts.POST(
      siteRequest(`/hajj/seasons/${slug}/drafts`, { method: 'POST' }),
      segment({ seasonSlug: slug }),
    );

    expect(response.status).toBe(404);
    expect(mocks.createHajjDraft).not.toHaveBeenCalled();
  });

  it('answers 422 CLOSED outside the registration window', async () => {
    useSeasons(hajjSeason({ registration_closes_at: '2001-01-01T00:00:00Z' }));

    const response = await drafts.POST(
      siteRequest(`/hajj/seasons/${SEASON_SLUG}/drafts`, { method: 'POST' }),
      segment(SEASON),
    );

    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('CLOSED');
  });

  it('answers 429 when the visitor made too many drafts', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });

    const response = await drafts.POST(
      siteRequest(`/hajj/seasons/${SEASON_SLUG}/drafts`, { method: 'POST' }),
      segment(SEASON),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
  });
});

describe('POST /hajj/seasons/{seasonSlug}/drafts/{draftId}/upload', () => {
  it('stores the photo in a draft of the season', async () => {
    const response = await uploadRequest(DRAFT_ID, {
      kind: 'pasfoto',
      person_key: '0',
      file: photo(),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path: `drafts/hajj/${DRAFT_ID}/0/pasfoto_1.png` });
    expect(mocks.isUsableHajjDraft).toHaveBeenCalledWith({
      seasonId: SEASON_ID,
      draftId: DRAFT_ID,
      token: HAJJ_DRAFT_TOKEN,
    });
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: `sites:${SITE_ID}:hajj-upload`,
        limit: 60,
        clientIp: '203.0.113.7',
      }),
    );
  });

  it.each([
    ['a draft of another season', FOREIGN_DRAFT_ID],
    ['an unknown draft', 'abababab-abab-4bab-8bab-abababababab'],
    ['a draft id that is not a uuid', 'nope'],
  ])('answers 404 for %s without storing', async (_label, draftId) => {
    const response = await uploadRequest(draftId, {
      kind: 'pasfoto',
      person_key: '0',
      file: photo(),
    });

    expect(response.status).toBe(404);
    expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['another person', { kind: 'pasfoto', person_key: '1' }],
    ['an unknown kind', { kind: 'selfie', person_key: '0' }],
  ])('answers 422 INVALID for %s', async (_label, form) => {
    const response = await uploadRequest(DRAFT_ID, { ...form, file: photo() });

    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('INVALID');
  });

  it('passes the photo check refusal through as 422 INVALID with its sentence', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({
      ok: false,
      reason: 'invalid_file',
      message: 'too heavy',
    });

    const response = await uploadRequest(DRAFT_ID, {
      kind: 'pasfoto',
      person_key: '0',
      file: photo(),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: 'INVALID',
      reason: 'invalid_file',
      error: expect.any(String),
    });
  });

  it('takes the token from the form field when the header was dropped', async () => {
    const form = { kind: 'pasfoto', person_key: '0', file: photo() };
    const response = await uploadRequest(
      DRAFT_ID,
      { ...form, draft_token: HAJJ_DRAFT_TOKEN },
      null,
    );

    expect(response.status).toBe(200);
    expect(mocks.isUsableHajjDraft).toHaveBeenCalledWith(
      expect.objectContaining({ token: HAJJ_DRAFT_TOKEN }),
    );
  });

  it('answers 422 DRAFT_EXPIRED for a wrong or expired token', async () => {
    mocks.isUsableHajjDraft.mockResolvedValue(false);

    const response = await uploadRequest(DRAFT_ID, {
      kind: 'pasfoto',
      person_key: '0',
      file: photo(),
    });

    expect((await response.json()).code).toBe('DRAFT_EXPIRED');
  });
});

describe('POST /hajj/seasons/{seasonSlug}/registrations', () => {
  it('registers and mails links to the season page on the client site', async () => {
    const response = await register({
      ...hajjShortPayload(),
      base_url: 'https://test.demotravel.nl/hadj/',
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ registration_number: 'HAJJ-2027-00042' });
    const notice = mocks.notifyHajjRegistration.mock.calls[0]![0];
    expect(notice.links).toEqual({
      seasonUrl: 'https://test.demotravel.nl/hadj',
      dashboardPath: expect.stringContaining('reg-1'),
    });
    expect(notice.organization.id).toBe(ORG_ID);
    expect(mocks.submitHajjRegistration.mock.calls[0]![0].registration).not.toHaveProperty(
      'base_url',
    );
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-registrations`, limit: 5 }),
    );
  });

  it('links the potential it came from (card #860)', async () => {
    mocks.linkHajjPotential.mockResolvedValue(undefined);
    const response = await register(hajjShortPayload({ potential_token: 'a1'.repeat(24) }));

    expect(response.status).toBe(201);
    expect(mocks.linkHajjPotential).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ seasonId: SEASON_ID }),
      'reg-1',
    );
  });

  it('takes a registration without the photo that is named as failed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const response = await register(
      hajjShortPayload({ photo_path: null, photos_failed: ['photo_path'] }),
    );

    expect(response.status).toBe(201);
    const { registration } = mocks.submitHajjRegistration.mock.calls[0]![0];
    expect(registration.photos_failed).toEqual(['photo_path']);
  });

  it('takes a registration without photos although the season says required', async () => {
    const response = await register(hajjShortPayload({ photo_path: null, passport_path: null }));

    expect(response.status).toBe(201);
    expect(mocks.submitHajjRegistration).toHaveBeenCalledTimes(1);
  });

  it('mails links to the platform season page without base_url', async () => {
    await register(hajjShortPayload());

    const { links } = mocks.notifyHajjRegistration.mock.calls[0]![0];
    expect(links.seasonUrl).toMatch(new RegExp(`/hadj/demo-travel/${SEASON_SLUG}$`));
  });

  it('refuses a base_url outside the site base URLs before registering', async () => {
    const response = await register({
      ...hajjShortPayload(),
      base_url: 'https://evil.example/hadj',
    });

    expect(response.status).toBe(400);
    expect((await response.json()).details[0].path).toBe('base_url');
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers a filled honeypot with a fake 201, even when the season is closed', async () => {
    useSeasons(hajjSeason({ registration_closes_at: '2001-01-01T00:00:00Z' }));

    const response = await register(
      hajjShortPayload({ website: 'spam', draft_id: FOREIGN_DRAFT_ID }),
    );

    expect(response.status).toBe(201);
    expect((await response.json()).registration_number).toMatch(/^HAJJ-2027-\d{5}$/);
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
    expect(mocks.notifyHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 422 CLOSED outside the registration window', async () => {
    useSeasons(hajjSeason({ registration_closes_at: '2001-01-01T00:00:00Z' }));

    const response = await register(hajjShortPayload());

    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('CLOSED');
  });

  it('answers 404 for a draft of another season', async () => {
    const response = await register(hajjShortPayload({ draft_id: FOREIGN_DRAFT_ID }));

    expect(response.status).toBe(404);
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 404 for a season of another organization', async () => {
    expect((await register(hajjShortPayload(), 'other-season')).status).toBe(404);
  });

  it('keeps the Hajj codes: 422 INVALID with fields, 409 DUPLICATE', async () => {
    const invalid = await register(hajjShortPayload({ email: 'geen-mail' }));
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toMatchObject({
      code: 'INVALID',
      fields: { email: expect.any(String) },
    });

    mocks.submitHajjRegistration.mockResolvedValue({ kind: 'duplicate' });
    const duplicate = await register(hajjShortPayload());
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).code).toBe('DUPLICATE');
  });
});

describe('POST /hajj/seasons/{seasonSlug}/events', () => {
  function send(body: unknown, slug = SEASON_SLUG) {
    return events.POST(
      siteRequest(`/hajj/seasons/${slug}/events`, { method: 'POST', body }),
      segment({ seasonSlug: slug }),
    );
  }

  it('records the batch for the season of the path and the key organization', async () => {
    const response = await send(eventBatch());

    expect(response.status).toBe(204);
    expect(mocks.recordHajjAnalyticsBatch).toHaveBeenCalledWith(
      { organizationId: ORG_ID, seasonId: SEASON_ID },
      expect.objectContaining({ deviceType: 'mobile' }),
    );
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:hajj-events`, limit: 3000 }),
    );
  });

  it('refuses an organization or season in the body with 400 INVALID', async () => {
    const response = await send(eventBatch({ organizationId: ORG_ID }));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('INVALID');
    expect(mocks.recordHajjAnalyticsBatch).not.toHaveBeenCalled();
  });

  it('answers 404 for a season of another organization', async () => {
    expect((await send(eventBatch(), 'other-season')).status).toBe(404);
  });
});
