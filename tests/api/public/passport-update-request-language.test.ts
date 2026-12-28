// @vitest-environment node
// See passport-update.test.ts: multipart bodies need undici's own File/FormData.
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: the passport-update endpoint answers in the language of the
// request (the token page sends its language along). Which language a request
// has is decided in resolveRequestAppLocale and tested there; these cases give
// the route each language and read the sentences from the catalog.

const requestLocaleMock = vi.hoisted(() => vi.fn<() => Promise<EnabledLocale>>());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

const submitPassportUpdateMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-submit-service', () => ({
  submitPassportUpdate: (input: unknown) => submitPassportUpdateMock(input),
}));

const { POST } = await import('@/app/api/public/passport-update/route');

const LOCALES: EnabledLocale[] = ['nl', 'en', 'ar'];
const ENDPOINT = 'https://app.test/api/public/passport-update';

function invalidBodyRequest(): NextRequest {
  const formData = new FormData();
  formData.append('token', 'not-a-token');
  formData.append('passport_number', '');
  formData.append('passport_expiry_date', '31-01-2032');
  formData.append('file', new File(['<svg />'], 'paspoort.svg', { type: 'image/svg+xml' }));
  return new NextRequest(ENDPOINT, { method: 'POST', body: formData });
}

function withoutFileRequest(): NextRequest {
  const formData = new FormData();
  formData.append('token', 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687');
  formData.append('passport_number', 'NL1234567');
  formData.append('passport_expiry_date', '2032-01-31');
  return new NextRequest(ENDPOINT, { method: 'POST', body: formData });
}

async function read(response: Response) {
  return (await response.json()) as { error: string; details: Record<string, string[]> };
}

beforeEach(() => {
  requestLocaleMock.mockReset();
  submitPassportUpdateMock.mockReset();
});

describe('passport-update request language', () => {
  it('answers in Dutch without a language signal, word for word as before', async () => {
    requestLocaleMock.mockResolvedValue('nl');

    const response = await POST(invalidBodyRequest());
    const body = await read(response);

    expect(response.status).toBe(400);
    expect(body.error).toBe('Invalid request data');
    expect(body.details).toEqual({
      token: ['Ongeldige link'],
      passport_number: ['Paspoortnummer is verplicht'],
      passport_expiry_date: ['Ongeldig datumformaat (YYYY-MM-DD)'],
      file: ['Alleen PDF en afbeeldingen zijn toegestaan'],
    });
    expect(submitPassportUpdateMock).not.toHaveBeenCalled();
  });

  it('names the missing file in Dutch exactly as before', async () => {
    requestLocaleMock.mockResolvedValue('nl');

    const body = await read(await POST(withoutFileRequest()));

    expect(body.details.file).toEqual(['Kopie paspoort is verplicht']);
  });

  it.each(LOCALES)('refuses an invalid body in %s with the sentences of the catalog', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    const translate = await translatorFor(locale);

    const body = await read(await POST(invalidBodyRequest()));

    expect(body.error).toBe(translate('common.server.errors.invalidRequestData'));
    expect(body.details.token).toEqual([translate('public.passportUpdate.api.invalidLink')]);
    expect(body.details.passport_number).toEqual([
      translate('public.passportUpdate.api.numberRequired'),
    ]);
    expect(body.details.passport_expiry_date).toEqual([
      translate('public.passportUpdate.api.invalidDate'),
    ]);
    expect(body.details.file).toEqual([translate('public.completeProfile.api.fileTypeNotAllowed')]);
  });

  it('keeps the codes of the service answers language independent', async () => {
    requestLocaleMock.mockResolvedValue('ar');
    submitPassportUpdateMock.mockResolvedValue({ ok: false, code: 'TOKEN_EXPIRED' });
    const formData = new FormData();
    formData.append('token', 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687');
    formData.append('passport_number', 'NL1234567');
    formData.append('passport_expiry_date', '2032-01-31');
    formData.append('file', new File(['bytes'], 'paspoort.pdf', { type: 'application/pdf' }));

    const response = await POST(new NextRequest(ENDPOINT, { method: 'POST', body: formData }));

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({ error: 'TOKEN_EXPIRED' });
  });
});
