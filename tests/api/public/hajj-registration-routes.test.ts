// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HAJJ_DRAFT_ID,
  HAJJ_DRAFT_TOKEN,
  hajjShortPayload,
} from '../../stubs/hajj-registration-payload';

// Card #683: the public Hajj routes with mocked services: gate, rate limit, honeypot, status codes.

const mocks = vi.hoisted(() => ({
  loadPublishedHajjSeason: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  submitHajjRegistration: vi.fn(),
  notifyHajjRegistration: vi.fn(),
  createHajjDraft: vi.fn(),
  isUsableHajjDraft: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
  linkHajjPotential: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: mocks.loadPublishedHajjSeason,
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({
  // Card #703: no organisation lookup here; a request without a language signal is Dutch.
  readPublicPageLocaleFacts: async () => ({ forceDutch: false, organizationDefault: null }),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-registration/registration-submit-service', () => ({
  submitHajjRegistration: mocks.submitHajjRegistration,
}));
vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => ({
  linkHajjPotential: mocks.linkHajjPotential,
}));
vi.mock('@/lib/services/hajj-registration/registration-notifications', () => ({
  notifyHajjRegistration: mocks.notifyHajjRegistration,
}));
vi.mock('@/lib/services/hajj-registration/draft-service', () => ({
  createHajjDraft: mocks.createHajjDraft,
  isUsableHajjDraft: mocks.isUsableHajjDraft,
}));
vi.mock('@/lib/services/hajj-registration/draft-upload-service', () => ({
  uploadHajjDraftDocument: mocks.uploadHajjDraftDocument,
}));

const registrations = await import('@/app/api/public/hajj/[org]/[season]/registrations/route');
const drafts = await import('@/app/api/public/hajj/[org]/[season]/drafts/route');
const upload = await import('@/app/api/public/hajj/[org]/[season]/drafts/[draftId]/upload/route');

const BASE = 'https://app.test/api/public/hajj/umrah-travel/2027';
const PARAMS = { params: Promise.resolve({ org: 'umrah-travel', season: '2027' }) };

function gate(overrides: Record<string, unknown> = {}) {
  return {
    organization: { id: 'org-1', slug: 'umrah-travel', name: 'Demo', email: 'org@example.com' },
    season: {
      id: 'season-1',
      slug: 'hadj-mei-2027',
      expected_start_date: '2027-05-01',
      max_persons: 10,
      passport_copy_requirement: 'required',
      photo_requirement: 'required',
    },
    registrationState: 'open',
    ...overrides,
  };
}

function postJson(body: unknown) {
  return new NextRequest(`${BASE}/registrations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
    body: JSON.stringify(body),
  });
}

async function register(body: unknown = hajjShortPayload()) {
  const response = await registrations.POST(postJson(body), PARAMS);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadPublishedHajjSeason.mockResolvedValue(gate());
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.notifyHajjRegistration.mockResolvedValue(undefined);
  mocks.submitHajjRegistration.mockResolvedValue({
    kind: 'created',
    registrationId: 'reg-1',
    registrationNumber: 'HAJ-2027-0001',
  });
});

describe('POST registrations', () => {
  it('links the potential it came from, also when the first try fails (card #860)', async () => {
    const potential_token = 'a1'.repeat(24);
    mocks.linkHajjPotential.mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined);
    expect((await register(hajjShortPayload({ potential_token }))).status).toBe(201);
    expect(mocks.linkHajjPotential).toHaveBeenCalledTimes(2);
    expect(mocks.linkHajjPotential).toHaveBeenLastCalledWith(
      { seasonId: 'season-1', tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/) },
      'reg-1',
    );
  });

  it('registers whatever the potential token is, and links only a sent registration', async () => {
    expect((await register(hajjShortPayload({ potential_token: 12 }))).status).toBe(201);
    mocks.submitHajjRegistration.mockResolvedValueOnce({ kind: 'duplicate' });
    await register(hajjShortPayload({ potential_token: 'a1'.repeat(24) }));
    expect(mocks.linkHajjPotential).not.toHaveBeenCalled();
  });

  it('creates the registration, notifies and answers 201', async () => {
    const { status, body } = await register();
    expect(status).toBe(201);
    expect(body).toEqual({ registration_number: 'HAJ-2027-0001' });
    expect(mocks.notifyHajjRegistration).toHaveBeenCalledOnce();
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'hajj-registrations', limit: 5, clientIp: '203.0.113.9' }),
    );
  });

  it('still answers 201 when the notifications fail', async () => {
    mocks.notifyHajjRegistration.mockRejectedValue(new Error('resend down'));
    expect((await register()).status).toBe(201);
  });

  it.each([
    ['no photo', { photo_path: null, passport_path: null }],
    ['only the passport photo', { passport_path: null }],
    ['only the passport copy', { photo_path: null }],
    ['both photos', {}],
  ])('accepts %s although the season still says required', async (_case, photos) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect((await register(hajjShortPayload(photos))).status).toBe(201);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('still refuses a registration without consent', async () => {
    const { status } = await register(
      hajjShortPayload({ photo_path: null, passport_path: null, consent: false }),
    );

    expect(status).toBe(422);
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('accepts a named failed photo and logs it without personal data', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const body = hajjShortPayload({ photo_path: null, photos_failed: ['photo_path'] });
    expect((await register(body)).status).toBe(201);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('photo that failed to upload'), {
      organization: 'umrah-travel',
      season: 'hadj-mei-2027',
      fields: ['photo_path'],
      host: null,
    });
    warn.mockRestore();
  });

  it('refuses a photo for a slot the season hides', async () => {
    mocks.loadPublishedHajjSeason.mockResolvedValue(
      gate({ season: { ...gate().season, photo_requirement: 'hidden' } }),
    );

    const { status, body } = await register(hajjShortPayload());

    expect(status).toBe(422);
    expect(body).toMatchObject({ fields: { photo_path: expect.any(String) } });
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 409 DUPLICATE with the decision #28 text', async () => {
    mocks.submitHajjRegistration.mockResolvedValue({ kind: 'duplicate' });
    const { status, body } = await register();
    expect(status).toBe(409);
    expect(body).toMatchObject({ code: 'DUPLICATE', error: expect.stringMatching(/al geregistreerd/) });
  });

  it('puts a used passport number at its field, without saying who holds it', async () => {
    mocks.submitHajjRegistration.mockResolvedValue({
      kind: 'duplicate',
      passport: { number: 'NX1234567', name: 'Aisha Jansen' },
    });
    const { status, body } = await register();
    expect(status).toBe(409);
    expect(body).toEqual({
      code: 'DUPLICATE',
      error:
        'Het paspoortnummer NX1234567 van Aisha Jansen is al gebruikt voor dit seizoen. Controleer het nummer. Je ingevulde gegevens staan er nog.',
      fields: {
        passport_number: 'Dit paspoortnummer is al gebruikt voor dit seizoen. Controleer het nummer.',
      },
    });
  });

  it('answers 422 DRAFT_EXPIRED for an expired or foreign draft', async () => {
    mocks.submitHajjRegistration.mockResolvedValue({ kind: 'draft_expired' });
    expect((await register()).body.code).toBe('DRAFT_EXPIRED');
  });

  it('answers 422 INVALID with Dutch field errors before calling the service', async () => {
    const { status, body } = await register(hajjShortPayload({ email: 'geen-mail' }));
    expect(status).toBe(422);
    expect(body).toMatchObject({ code: 'INVALID', fields: { email: 'Vul een geldig e-mailadres in.' } });
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 422 INVALID for more co-travellers than the season allows', async () => {
    const { status, body } = await register(hajjShortPayload({ companion_count: 10 }));
    expect(status).toBe(422);
    expect(body).toMatchObject({ code: 'INVALID', fields: { companion_count: expect.any(String) } });
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 422 CLOSED outside the window and 404 for an unknown season', async () => {
    mocks.loadPublishedHajjSeason.mockResolvedValueOnce(gate({ registrationState: 'closed' }));
    expect((await register()).body.code).toBe('CLOSED');
    mocks.loadPublishedHajjSeason.mockResolvedValueOnce(null);
    expect((await register()).status).toBe(404);
  });

  it('fakes a 201 for a filled honeypot and stores nothing', async () => {
    const { status, body } = await register(hajjShortPayload({ website: 'https://spam.test' }));
    expect(status).toBe(201);
    expect(body.registration_number).toMatch(/^HAJJ-2027-\d{5}$/);
    expect(mocks.submitHajjRegistration).not.toHaveBeenCalled();
    expect(mocks.notifyHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 429 once the limit is used up', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 600 });
    expect((await register()).status).toBe(429);
    expect(mocks.loadPublishedHajjSeason).not.toHaveBeenCalled();
  });

  it('never leaks an internal error', async () => {
    mocks.submitHajjRegistration.mockRejectedValue(new Error('relation "secret" does not exist'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { status, body } = await register();
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});

describe('POST drafts', () => {
  it('creates a draft (limit 20) and refuses one for a closed season', async () => {
    mocks.createHajjDraft.mockResolvedValue({ draft_id: HAJJ_DRAFT_ID, draft_token: HAJJ_DRAFT_TOKEN });
    const request = () => new NextRequest(`${BASE}/drafts`, { method: 'POST', body: '{}' });
    const created = await drafts.POST(request(), PARAMS);
    expect(created.status).toBe(201);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'hajj-drafts', limit: 20 }));
    mocks.loadPublishedHajjSeason.mockResolvedValueOnce(gate({ registrationState: 'not_open' }));
    expect((await drafts.POST(request(), PARAMS)).status).toBe(422);
  });
});

describe('POST drafts/[draftId]/upload', () => {
  const uploadParams = {
    params: Promise.resolve({ org: 'umrah-travel', season: '2027', draftId: HAJJ_DRAFT_ID }),
  };

  // `token: null` leaves the header out; `field` sends the token in the form as well.
  function uploadRequest(
    fields: { kind?: string; personKey?: string; token?: string | null; field?: string } = {},
  ) {
    const form = new FormData();
    form.append('kind', fields.kind ?? 'pasfoto');
    form.append('person_key', fields.personKey ?? '0');
    form.append('file', new File([new Uint8Array([1, 2, 3])], 'pasfoto.png', { type: 'image/png' }));
    if (fields.field !== undefined) {
      form.append('draft_token', fields.field);
    }
    const token = fields.token === undefined ? HAJJ_DRAFT_TOKEN : fields.token;
    return new NextRequest(`${BASE}/drafts/${HAJJ_DRAFT_ID}/upload`, {
      method: 'POST',
      headers: { host: 'site.test', ...(token === null ? {} : { 'x-draft-token': token }) },
      body: form,
    });
  }

  beforeEach(() => {
    mocks.isUsableHajjDraft.mockResolvedValue(true);
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: true, path: 'drafts/hajj/x/0/pasfoto_1.png' });
  });

  it('stores the photo in the caller’s draft', async () => {
    const response = await upload.POST(uploadRequest(), uploadParams);
    expect(response.status).toBe(200);
    expect(mocks.isUsableHajjDraft).toHaveBeenCalledWith({ seasonId: 'season-1', draftId: HAJJ_DRAFT_ID, token: HAJJ_DRAFT_TOKEN });
    expect(mocks.uploadHajjDraftDocument).toHaveBeenCalledWith(expect.objectContaining({ personKey: 0, kind: 'pasfoto' }));
  });

  it('answers DRAFT_EXPIRED for another draft’s token', async () => {
    mocks.isUsableHajjDraft.mockResolvedValue(false);
    const response = await upload.POST(uploadRequest({ token: 'b'.repeat(48) }), uploadParams);
    expect(response.status).toBe(422);
    expect(((await response.json()) as { code: string }).code).toBe('DRAFT_EXPIRED');
    expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  });

  it('refuses a hidden document, anyone but the main booker and a malformed token', async () => {
    mocks.loadPublishedHajjSeason.mockResolvedValueOnce(
      gate({ season: { ...gate().season, photo_requirement: 'hidden' } }),
    );
    expect((await upload.POST(uploadRequest(), uploadParams)).status).toBe(422);
    expect((await upload.POST(uploadRequest({ personKey: '1' }), uploadParams)).status).toBe(422);
    expect((await upload.POST(uploadRequest({ personKey: '00' }), uploadParams)).status).toBe(422);
    expect((await upload.POST(uploadRequest({ token: 'nope' }), uploadParams)).status).toBe(422);
    expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  });

  it('passes the Dutch message of a rejected file through', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: false, reason: 'invalid_file', message: 'Dit is geen PNG.' });
    const response = await upload.POST(uploadRequest(), uploadParams);
    expect(((await response.json()) as { error: string }).error).toBe('Dit is geen PNG.');
  });

  const usedToken = () => mocks.isUsableHajjDraft.mock.calls[0][0].token as string;

  it('reads the token from the form field without a header', async () => {
    const request = uploadRequest({ token: null, field: HAJJ_DRAFT_TOKEN });
    expect((await upload.POST(request, uploadParams)).status).toBe(200);
    expect(usedToken()).toBe(HAJJ_DRAFT_TOKEN);
  });

  it('prefers the form field over the header', async () => {
    const request = uploadRequest({ token: 'b'.repeat(48), field: HAJJ_DRAFT_TOKEN });
    expect((await upload.POST(request, uploadParams)).status).toBe(200);
    expect(usedToken()).toBe(HAJJ_DRAFT_TOKEN);
  });

  it('refuses and logs, without the token, an upload that has none', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const response = await upload.POST(uploadRequest({ token: null }), uploadParams);
    const body = (await response.json()) as Record<string, unknown>;
    expect(response.status).toBe(422);
    expect(body.code).toBe('INVALID');
    expect(body).not.toHaveProperty('reason');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no draft token'), {
      organization: 'umrah-travel',
      season: 'hadj-mei-2027',
      host: 'site.test',
    });
    warn.mockRestore();
  });

  it('answers an expired draft when only the field carries the token', async () => {
    mocks.isUsableHajjDraft.mockResolvedValue(false);
    const request = uploadRequest({ token: null, field: HAJJ_DRAFT_TOKEN });
    const response = await upload.POST(request, uploadParams);
    expect(((await response.json()) as { code: string }).code).toBe('DRAFT_EXPIRED');
  });

  it('refuses a malformed token in the field', async () => {
    const request = uploadRequest({ token: null, field: 'nope' });
    expect((await upload.POST(request, uploadParams)).status).toBe(422);
    expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  });

  it('marks a refused picture as such, and nothing else', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValueOnce({
      ok: false,
      reason: 'invalid_file',
      message: 'Dit is geen PNG.',
    });
    const refused = await upload.POST(uploadRequest(), uploadParams);
    expect(await refused.json()).toMatchObject({ code: 'INVALID', reason: 'invalid_file' });
    mocks.uploadHajjDraftDocument.mockResolvedValueOnce({ ok: false, reason: 'storage' });
    const failed = await upload.POST(uploadRequest(), uploadParams);
    expect(await failed.json()).not.toHaveProperty('reason');
  });

});
