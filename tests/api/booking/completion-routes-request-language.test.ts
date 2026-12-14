// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type * as BookingDraftService from '@/lib/services/booking/booking-draft-service';

// Card #703: the five routes of the profile page answer their refusals in the
// language of the request. A request without any language signal gets the Dutch
// sentence of before the card, byte for byte. Which language a request has is
// decided in resolveRequestAppLocale and tested there.

const requestLocaleMock = vi.hoisted(() => vi.fn<() => Promise<EnabledLocale>>());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

// What the database answers: the token row, and the RPC refusals.
const database = vi.hoisted(() => ({
  row: { data: null as unknown, error: { message: 'not found' } as unknown },
  rpc: { data: null as unknown, error: null as unknown },
}));
vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, unknown> = {};
  for (const method of ['from', 'select', 'eq']) {
    chain[method] = () => chain;
  }
  chain.single = async () => database.row;
  chain.maybeSingle = async () => database.row;
  chain.rpc = async () => database.rpc;
  return { getSupabaseAdmin: () => chain };
});
vi.mock('@/lib/repositories/secure-document-repository', () => ({ uploadDocument: vi.fn() }));

// The photo route checks the link first; these cases are about the photo itself.
vi.mock('@/lib/services/booking/booking-draft-service', async (importActual) => {
  const actual = await importActual<typeof BookingDraftService>();
  return { ...actual, validateTokenAndPilgrimOwnership: vi.fn().mockResolvedValue(undefined) };
});

const { POST: processCompletionRoute } = await import('@/app/api/booking/process-completion/route');
const { POST: saveDraftRoute } = await import('@/app/api/booking/save-draft/route');
const { POST: uploadDraftRoute } = await import('@/app/api/booking/upload-draft/route');
const { POST: uploadPhotoRoute } = await import('@/app/api/booking/upload-photo/route');
const { POST: extrasAssignmentRoute } = await import('@/app/api/booking/extras-assignment/route');

const LOCALES: EnabledLocale[] = ['nl', 'en', 'ar'];
const TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const PILGRIM_ID = '8d2e4f6a-1b3c-4d5e-8f70-123456789abc';

function jsonRequest(path: string, body: unknown): NextRequest {
  return new NextRequest(`https://preview.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function uploadRequest(path: string, file?: File): NextRequest {
  const form = new FormData();
  form.append('token', TOKEN);
  form.append('booking_pilgrim_id', PILGRIM_ID);
  if (file) {
    form.append('file', file);
  }
  return new NextRequest(`https://preview.test${path}`, { method: 'POST', body: form });
}

async function catalogSentence(locale: EnabledLocale, key: string): Promise<string> {
  return (await translatorFor(locale))(key);
}

async function answerOf(response: Response) {
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  database.row = { data: null, error: { message: 'not found' } };
  database.rpc = { data: null, error: null };
  requestLocaleMock.mockResolvedValue('nl');
});

describe('process-completion', () => {
  async function call() {
    return answerOf(
      await processCompletionRoute(
        jsonRequest('/api/booking/process-completion', { token: TOKEN, pilgrims: [{}] }),
      ),
    );
  }

  it('answers an unusable link in Dutch without a language signal, as before', async () => {
    expect(await call()).toEqual({
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        error: 'Deze link is verlopen of al gebruikt. Neem contact op met uw reisorganisatie.',
      },
    });
  });

  it.each(LOCALES)('answers an unusable link in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    const { status, body } = await call();

    expect(status).toBe(400);
    expect(body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.tokenUnusable'),
    );
  });
});

describe('save-draft', () => {
  async function call(body: unknown) {
    return answerOf(await saveDraftRoute(jsonRequest('/api/booking/save-draft', body)));
  }

  it('keeps the invalid-request answer of before for a request without a language signal', async () => {
    expect(await call({ token: '' })).toEqual({
      status: 400,
      body: {
        error: 'Invalid request data',
        details: {
          token: ['Token is required'],
          pilgrims: ['Invalid input: expected array, received undefined'],
        },
      },
    });
  });

  it.each(LOCALES)('answers an invalid request in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    const { status, body } = await call({ token: TOKEN });

    expect(status).toBe(400);
    expect(body.error).toBe(
      await catalogSentence(locale, 'common.server.errors.invalidRequestData'),
    );
    expect(Object.keys(body.details)).toEqual(['pilgrims']);
  });

  it.each(LOCALES)('answers an invalid link in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    database.rpc = { data: null, error: { message: 'COMPLETION_TOKEN_INVALID' } };

    const { status, body } = await call({
      token: TOKEN,
      pilgrims: [{ booking_pilgrim_id: PILGRIM_ID }],
    });

    expect(status).toBe(400);
    expect(body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.invalidLink'),
    );
  });

  it('answers an invalid link in Dutch as before', async () => {
    database.rpc = { data: null, error: { message: 'COMPLETION_TOKEN_INVALID' } };

    expect((await call({ token: TOKEN, pilgrims: [{}] })).body.error).toBe(
      'Ongeldige of verlopen link',
    );
  });
});

describe('upload-draft', () => {
  async function call(file?: File) {
    return answerOf(await uploadDraftRoute(uploadRequest('/api/booking/upload-draft', file)));
  }

  it('answers a missing file in Dutch without a language signal, as before', async () => {
    expect(await call()).toEqual({
      status: 400,
      body: { code: 'VALIDATION_FAILED', error: 'Geen bestand geupload' },
    });
  });

  it.each(LOCALES)('answers a missing file in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    expect((await call()).body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.noFile'),
    );
  });

  it.each(LOCALES)('answers an unknown link in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    const { body } = await call(new File(['x'], 'passport.pdf', { type: 'application/pdf' }));

    expect(body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.invalidLink'),
    );
  });
});

describe('upload-photo', () => {
  async function call(file?: File) {
    return answerOf(await uploadPhotoRoute(uploadRequest('/api/booking/upload-photo', file)));
  }
  const notAJpeg = () => new File(['not a photo'], 'photo.png', { type: 'image/png' });

  it('answers a photo that is no JPEG in Dutch without a language signal, as before', async () => {
    expect(await call(notAJpeg())).toEqual({
      status: 400,
      body: { code: 'VALIDATION_FAILED', error: 'Een pasfoto moet een JPEG-afbeelding zijn.' },
    });
  });

  it.each(LOCALES)('answers a photo that is no JPEG in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    expect((await call(notAJpeg())).body.error).toBe(
      await catalogSentence(locale, 'pilgrims.passportPhoto.messages.notJpeg'),
    );
  });

  it.each(LOCALES)('answers a missing file in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    expect((await call()).body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.noFile'),
    );
  });
});

describe('extras-assignment', () => {
  const body = {
    token: TOKEN,
    extras: [
      { extra_code: 'diner', assignments: [{ booking_pilgrim_id: PILGRIM_ID, quantity: 1 }] },
    ],
  };
  async function call(payload: unknown = body) {
    return answerOf(
      await extrasAssignmentRoute(jsonRequest('/api/booking/extras-assignment', payload)),
    );
  }

  it('answers an unknown link in Dutch without a language signal, as before', async () => {
    expect(await call()).toEqual({
      status: 400,
      body: { code: 'VALIDATION_FAILED', error: 'Ongeldige of verlopen link' },
    });
  });

  it.each(LOCALES)('answers an unknown link in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    expect((await call()).body.error).toBe(
      await catalogSentence(locale, 'public.completeProfile.api.invalidLink'),
    );
  });

  it.each(LOCALES)('answers an invalid request in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);

    const { status, body: answer } = await call({ token: TOKEN, extras: [] });

    expect(status).toBe(400);
    expect(answer.error).toBe(
      await catalogSentence(locale, 'common.server.errors.invalidRequestData'),
    );
  });
});
