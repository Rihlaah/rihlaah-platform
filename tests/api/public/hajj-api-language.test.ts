// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HAJJ_DRAFT_ID,
  HAJJ_DRAFT_TOKEN,
  hajjShortPayload,
} from '../../stubs/hajj-registration-payload';

// Card #703: the public Hajj API answers in the language of the visitor on the generic Hajj page and in
// Dutch for an organisation with its own skin (Celebrity Holidays), whatever the cookie or browser
// says. Every public entry point is listed: registration, draft, upload and analytics events.

const mocks = vi.hoisted(() => ({
  loadPublishedHajjSeason: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  submitHajjRegistration: vi.fn(),
  notifyHajjRegistration: vi.fn(),
  createHajjDraft: vi.fn(),
  isUsableHajjDraft: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
  insertHajjAnalyticsEvents: vi.fn(),
  organizationLocale: vi.fn(),
  pageSettings: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: mocks.loadPublishedHajjSeason,
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-registration/registration-submit-service', () => ({
  submitHajjRegistration: mocks.submitHajjRegistration,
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
vi.mock('@/lib/repositories/hajj-analytics-events-repository', () => ({
  insertHajjAnalyticsEvents: mocks.insertHajjAnalyticsEvents,
}));
vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: mocks.organizationLocale,
  findOrganizationLocaleByBooking: vi.fn(),
  findOrganizationLocaleByPayment: vi.fn(),
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: mocks.pageSettings,
}));

const registrations = await import('@/app/api/public/hajj/[org]/[season]/registrations/route');
const drafts = await import('@/app/api/public/hajj/[org]/[season]/drafts/route');
const upload = await import('@/app/api/public/hajj/[org]/[season]/drafts/[draftId]/upload/route');
const events = await import('@/app/api/public/hajj/[org]/[season]/events/route');

const BASE = 'https://app.test/api/public/hajj/acme/2027';
const PARAMS = { params: Promise.resolve({ org: 'acme', season: '2027' }) };
const UPLOAD_PARAMS = {
  params: Promise.resolve({ org: 'acme', season: '2027', draftId: HAJJ_DRAFT_ID }),
};
const SKIN = 'celebrity-holidays-hajj';

interface Signals {
  cookie?: string;
  language?: string;
}

type Call = (signals: Signals) => Promise<{ status: number; body: Record<string, unknown> }>;

function headersOf(signals: Signals, extra: Record<string, string> = {}): Record<string, string> {
  return {
    'x-forwarded-for': '203.0.113.9',
    ...(signals.cookie ? { cookie: `rihlaah_locale=${signals.cookie}` } : {}),
    ...(signals.language ? { 'accept-language': signals.language } : {}),
    ...extra,
  };
}

async function answer(response: Response) {
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

function gate() {
  return {
    organization: { id: 'org-1', slug: 'acme', name: 'Acme', email: 'org@example.com' },
    season: {
      id: 'season-1',
      slug: '2027',
      expected_start_date: '2027-05-01',
      max_persons: 10,
      passport_copy_requirement: 'required',
      photo_requirement: 'required',
    },
    registrationState: 'closed',
  };
}

function uploadRequest(signals: Signals) {
  const form = new FormData();
  form.append('kind', 'pasfoto');
  form.append('person_key', '0');
  form.append('file', new File([new Uint8Array([1, 2, 3])], 'pasfoto.png', { type: 'image/png' }));
  return new NextRequest(`${BASE}/drafts/${HAJJ_DRAFT_ID}/upload`, {
    method: 'POST',
    headers: headersOf(signals, { 'x-draft-token': HAJJ_DRAFT_TOKEN }),
    body: form,
  });
}

const ENTRY_POINTS: Array<{ name: string; call: Call }> = [
  {
    name: 'the registration call (closed season)',
    call: async (signals) =>
      answer(
        await registrations.POST(
          new NextRequest(`${BASE}/registrations`, {
            method: 'POST',
            headers: headersOf(signals, { 'content-type': 'application/json' }),
            body: JSON.stringify(hajjShortPayload()),
          }),
          PARAMS,
        ),
      ),
  },
  {
    name: 'the draft call (closed season)',
    call: async (signals) =>
      answer(
        await drafts.POST(
          new NextRequest(`${BASE}/drafts`, {
            method: 'POST',
            headers: headersOf(signals),
            body: '{}',
          }),
          PARAMS,
        ),
      ),
  },
  {
    name: 'the photo upload call (closed season)',
    call: async (signals) => answer(await upload.POST(uploadRequest(signals), UPLOAD_PARAMS)),
  },
];

const CLOSED_TEXT = {
  nl: 'De vooraanmelding is op dit moment niet geopend.',
  en: 'Pre-registration is not open at the moment.',
  ar: 'التسجيل المسبق غير مفتوح حاليا.',
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadPublishedHajjSeason.mockResolvedValue(gate());
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.organizationLocale.mockResolvedValue({ organizationId: 'org-1', defaultLocale: 'ar' });
  mocks.pageSettings.mockResolvedValue({ checkoutTemplate: 'basic' });
  mocks.isUsableHajjDraft.mockResolvedValue(true);
});

describe.each(ENTRY_POINTS)('$name', ({ call }) => {
  it.each([{ cookie: 'en', language: 'en-GB' }, { cookie: 'ar' }, { language: 'ar-SA,ar;q=0.9' }])(
    'answers an organisation with its own skin in Dutch for %o',
    async (signals) => {
      mocks.pageSettings.mockResolvedValue({ checkoutTemplate: SKIN });
      const { body } = await call(signals);
      expect(body.error).toBe(CLOSED_TEXT.nl);
    },
  );

  it('answers the generic page in the language of the cookie, then the browser', async () => {
    expect((await call({ cookie: 'en', language: 'nl-NL' })).body.error).toBe(CLOSED_TEXT.en);
    expect((await call({ cookie: 'ar' })).body.error).toBe(CLOSED_TEXT.ar);
    expect((await call({ language: 'nl-NL' })).body.error).toBe(CLOSED_TEXT.nl);
  });

  it('falls back to the default language of the organisation, then Dutch without any signal', async () => {
    expect((await call({ language: 'de-DE' })).body.error).toBe(CLOSED_TEXT.ar);
    expect((await call({})).body.error).toBe(CLOSED_TEXT.ar);
    mocks.organizationLocale.mockResolvedValue({ organizationId: 'org-1', defaultLocale: 'fr' });
    expect((await call({})).body.error).toBe(CLOSED_TEXT.nl);
  });

  it('answers in Dutch when the organisation cannot be read', async () => {
    mocks.organizationLocale.mockRejectedValue(new Error('database down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await call({ cookie: 'en', language: 'en-GB' })).body.error).toBe(CLOSED_TEXT.nl);
  });
});

describe('the answers that carry values or a verdict of the form', () => {
  beforeEach(() => {
    mocks.loadPublishedHajjSeason.mockResolvedValue({ ...gate(), registrationState: 'open' });
  });

  function register(signals: Signals, payload = hajjShortPayload({ email: 'geen-mail' })) {
    return registrations.POST(
      new NextRequest(`${BASE}/registrations`, {
        method: 'POST',
        headers: headersOf(signals, { 'content-type': 'application/json' }),
        body: JSON.stringify(payload),
      }),
      PARAMS,
    );
  }

  it('translates the field errors of the form with the language of the visitor', async () => {
    const dutch = await answer(await register({ language: 'nl-NL' }));
    const english = await answer(await register({ cookie: 'en' }));
    const arabic = await answer(await register({ cookie: 'ar' }));
    expect(dutch.body.fields).toEqual({ email: 'Vul een geldig e-mailadres in.' });
    expect(english.body.fields).toEqual({ email: 'Enter a valid e-mail address.' });
    expect(arabic.body.fields).toEqual({ email: 'أدخل بريدا إلكترونيا صالحا.' });
    expect(english.status).toBe(422);
    expect(english.body.code).toBe('INVALID');
  });

  it('keeps the Dutch field errors for an organisation with its own skin', async () => {
    mocks.pageSettings.mockResolvedValue({ checkoutTemplate: SKIN });
    const { body } = await answer(await register({ cookie: 'en', language: 'en-GB' }));
    expect(body.fields).toEqual({ email: 'Vul een geldig e-mailadres in.' });
  });

  it('translates the limit of co-travellers with its number', async () => {
    const payload = hajjShortPayload({ companion_count: 10 });
    const english = await answer(await register({ cookie: 'en' }, payload));
    const dutch = await answer(await register({ cookie: 'nl' }, payload));
    expect(english.body.fields).toEqual({
      companion_count: 'You can register at most 9 co-travellers.',
    });
    expect(dutch.body.fields).toEqual({
      companion_count: 'Je kunt met maximaal 9 medereizigers aanmelden.',
    });
  });

  it('answers the duplicate sentence in the language of the visitor', async () => {
    mocks.submitHajjRegistration.mockResolvedValue({ kind: 'duplicate' });
    const english = await answer(await register({ cookie: 'en' }, hajjShortPayload()));
    expect(english.status).toBe(409);
    expect(english.body.error).toMatch(/already registered/);
  });

  it('translates a known refusal of a photo and passes any other text through', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({
      ok: false,
      reason: 'invalid_file',
      message: 'De pasfoto moet precies 480 x 640 pixels zijn.',
    });
    const english = await answer(await upload.POST(uploadRequest({ cookie: 'en' }), UPLOAD_PARAMS));
    expect(english.body.error).toBe('The passport photo must be exactly 480 x 640 pixels.');
    const dutch = await answer(await upload.POST(uploadRequest({ language: 'nl' }), UPLOAD_PARAMS));
    expect(dutch.body.error).toBe('De pasfoto moet precies 480 x 640 pixels zijn.');
    mocks.uploadHajjDraftDocument.mockResolvedValue({
      ok: false,
      reason: 'invalid_file',
      message: 'Raw text of another service.',
    });
    const raw = await answer(await upload.POST(uploadRequest({ cookie: 'ar' }), UPLOAD_PARAMS));
    expect(raw.body.error).toBe('Raw text of another service.');
  });

  it('translates the storage failure of a photo', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: false, reason: 'storage' });
    const english = await answer(await upload.POST(uploadRequest({ cookie: 'en' }), UPLOAD_PARAMS));
    expect(english.status).toBe(500);
    expect(english.body.error).toBe('Saving the photo failed. Please try again.');
  });
});

describe('the analytics events call', () => {
  function sendEvents(signals: Signals, raw = 'not json') {
    return events.POST(
      new NextRequest(`${BASE}/events`, {
        method: 'POST',
        headers: headersOf(signals, { 'content-type': 'text/plain' }),
        body: raw,
      }),
      PARAMS,
    );
  }

  beforeEach(() => {
    mocks.loadPublishedHajjSeason.mockResolvedValue({ ...gate(), registrationState: 'open' });
  });

  it('answers an invalid batch in the language of the visitor', async () => {
    expect((await answer(await sendEvents({ cookie: 'en' }))).body.error).toBe(
      'This data did not arrive correctly.',
    );
    expect((await answer(await sendEvents({ language: 'nl-NL' }))).body.error).toBe(
      'Deze gegevens zijn niet goed doorgekomen.',
    );
  });

  it('answers an invalid batch of an own skin in Dutch', async () => {
    mocks.pageSettings.mockResolvedValue({ checkoutTemplate: SKIN });
    expect((await answer(await sendEvents({ cookie: 'ar' }))).body.error).toBe(
      'Deze gegevens zijn niet goed doorgekomen.',
    );
  });

  it('answers an unknown season in the language of the visitor', async () => {
    mocks.loadPublishedHajjSeason.mockResolvedValue(null);
    const { status, body } = await answer(await sendEvents({ cookie: 'en' }));
    expect(status).toBe(404);
    expect(body.error).toBe('This Hajj registration does not exist (any more).');
  });
});

describe('the rate limit answer', () => {
  beforeEach(() => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 61.2 });
  });

  it('names the wait in the language of the visitor', async () => {
    const english = await ENTRY_POINTS[0].call({ cookie: 'en' });
    expect(english.status).toBe(429);
    expect(english.body).toMatchObject({
      code: 'RATE_LIMITED',
      error: 'Too many requests. Try again in 62 seconds.',
      retry_after_seconds: 62,
    });
    const dutch = await ENTRY_POINTS[0].call({ language: 'nl' });
    expect(dutch.body.error).toBe('Te veel verzoeken. Probeer het over 62 seconden opnieuw.');
    mocks.pageSettings.mockResolvedValue({ checkoutTemplate: SKIN });
    const ownSkin = await ENTRY_POINTS[1].call({ cookie: 'ar' });
    expect(ownSkin.body.error).toBe('Te veel verzoeken. Probeer het over 62 seconden opnieuw.');
  });

  it('never reads the organisation of a request that gets through', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.loadPublishedHajjSeason.mockResolvedValue({ ...gate(), registrationState: 'open' });
    mocks.createHajjDraft.mockResolvedValue({ draft_id: HAJJ_DRAFT_ID, draft_token: HAJJ_DRAFT_TOKEN });
    const created = await drafts.POST(
      new NextRequest(`${BASE}/drafts`, { method: 'POST', headers: headersOf({}), body: '{}' }),
      PARAMS,
    );
    expect(created.status).toBe(201);
    expect(mocks.organizationLocale).not.toHaveBeenCalled();
  });
});
