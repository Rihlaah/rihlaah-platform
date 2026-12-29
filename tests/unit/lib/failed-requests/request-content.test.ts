import { afterEach, describe, expect, it, vi } from 'vitest';

import { readAnswerContent } from '@/lib/observability/failed-requests/answer-content';
import { REDACTED } from '@/lib/observability/failed-requests/redact';
import {
  EMPTY_BODY,
  MAX_REQUEST_BYTES,
  readBodyContent,
} from '@/lib/observability/failed-requests/request-body';
import { allowedHeaders, visitorHashOf } from '@/lib/observability/failed-requests/request-meta';
import { buildPayload } from '@/lib/observability/failed-requests/request-payload';

const URL_ = 'https://app.test/api/x';

function post(body: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request(URL_, { method: 'POST', body, headers });
}

describe('readBodyContent', () => {
  it('reads JSON whatever the content type says and redacts it', async () => {
    const request = post('{"password":"x","passport_number":"NX1"}', {
      'content-type': 'text/plain',
    });

    const content = await readBodyContent(request, '/api/booking/create');

    expect(content.json).toEqual({ password: REDACTED, passport_number: 'NX1' });
  });

  it('reads form fields and describes the files', async () => {
    const form = new FormData();
    form.set('token', 'abc');
    form.set('passport_number', 'NX1');
    form.set('file', new File(['photo'], 'me.jpg', { type: 'image/jpeg' }));

    const content = await readBodyContent(post(form), '/api/booking/upload-photo');

    expect(content.fields).toEqual({ token: REDACTED, passport_number: 'NX1' });
    expect(content.files).toEqual([
      { field: 'file', part: 'file_0', name: 'me.jpg', type: 'image/jpeg', size: 5 },
    ]);
    expect(content.uploads.map(({ part }) => part)).toEqual(['file_0']);
  });

  it('reads an urlencoded body as fields', async () => {
    const request = post(new URLSearchParams({ wachtwoord: 'x', name: 'A' }));

    const content = await readBodyContent(request, '/api/x');

    expect(content.fields).toEqual({ wachtwoord: REDACTED, name: 'A' });
  });

  it('leaves out a file that does not fit', async () => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(MAX_REQUEST_BYTES + 1)], 'big.bin'));

    const content = await readBodyContent(post(form), '/api/x');

    expect(content.uploads).toEqual([]);
    expect(content.files[0]).toMatchObject({ name: 'big.bin', part: null });
  });

  it('keeps unreadable text, redacted', async () => {
    const content = await readBodyContent(post('hello token=abc'), '/api/booking/create');

    expect(content.text).toBe(`hello token=${REDACTED}`);
  });

  it.each([
    '/api/auth/x',
    '/api/sites/v1/account/reset-password',
    '/api/internal/send-pilgrim-activation',
    '/api/webhooks/x',
  ])('drops an unparsable or bare body on %s', async (route) => {
    for (const body of ['hunter2', '"hunter2"']) {
      const content = await readBodyContent(post(body), route);

      expect(content).toMatchObject({ text: null, json: null, fields: null });
    }
  });

  it('drops a broken multipart body instead of keeping its text', async () => {
    const request = post('password hunter2', { 'content-type': 'multipart/form-data' });

    const content = await readBodyContent(request, '/api/x');

    expect(content).toMatchObject({ text: null, fields: null });
  });
});

describe('readAnswerContent', () => {
  it('takes the reason code from the JSON answer and redacts the body', async () => {
    const answer = Response.json({ code: 'INVALID', token: 'abc' }, { status: 422 });

    expect(await readAnswerContent(answer)).toEqual({
      reasonCode: 'INVALID',
      body: { code: 'INVALID', token: REDACTED },
    });
  });

  it('has no reason without JSON or without an answer', async () => {
    expect(await readAnswerContent(new Response('boom'))).toEqual({
      reasonCode: null,
      body: 'boom',
    });
    expect(await readAnswerContent(null)).toEqual({ reasonCode: null, body: null });
  });
});

describe('buildPayload', () => {
  it('redacts the one-time code of a payment provider in the URL and keeps the rest', () => {
    const request = new Request(`${URL_}?code=ac_1&state=s1&error=access_denied`);

    const payload = buildPayload({
      request,
      content: EMPTY_BODY,
      error: undefined,
      responseBody: null,
    });

    expect(payload.query).toEqual({ code: REDACTED, state: REDACTED, error: 'access_denied' });
  });

  it('keeps a discount code in the body', async () => {
    const content = await readBodyContent(post('{"code":"EARLY10"}'), '/api/booking/create');

    const payload = buildPayload({
      request: post(''),
      content,
      error: undefined,
      responseBody: null,
    });

    expect(payload.json).toEqual({ code: 'EARLY10' });
  });
});

describe('allowedHeaders', () => {
  it('copies the allow-list only', () => {
    const headers = new Headers({
      'content-type': 'application/json',
      referer: 'https://x.test/p?token=abc',
      cookie: 'a=b',
      authorization: 'Bearer x',
      'x-forwarded-for': '1.2.3.4',
      'x-draft-token': 'secret',
    });

    expect(allowedHeaders(headers)).toEqual({
      'content-type': 'application/json',
      referer: 'https://x.test/p',
      'x-draft-token': 'present',
    });
  });
});

describe('visitorHashOf', () => {
  afterEach(() => vi.unstubAllEnvs());

  const day = '2026-12-28T10:00:00.000Z';
  const headers = (extra: Record<string, string>) =>
    new Headers({ 'user-agent': 'ua', 'x-forwarded-for': '10.0.0.1', ...extra });

  it('is a 64 hex hash that changes per day', () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'key');

    const first = visitorHashOf(headers({}), '/api/x', day);

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(visitorHashOf(headers({}), '/api/x', '2026-12-29T10:00:00.000Z')).not.toBe(first);
  });

  it('counts the visitor a site names, only on the site API', () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'key');
    const one = headers({ 'x-rihlaah-visitor-ip': '1.1.1.1' });
    const two = headers({ 'x-rihlaah-visitor-ip': '2.2.2.2' });

    expect(visitorHashOf(one, '/api/sites/v1/x', day)).not.toBe(
      visitorHashOf(two, '/api/sites/v1/x', day),
    );
    expect(visitorHashOf(one, '/api/x', day)).toBe(visitorHashOf(two, '/api/x', day));
  });

  it('is null without a secret', () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    expect(visitorHashOf(headers({}), '/api/x', day)).toBeNull();
  });
});
