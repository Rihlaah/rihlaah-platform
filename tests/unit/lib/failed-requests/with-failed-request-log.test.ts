import { NextResponse } from 'next/server';

import * as Sentry from '@sentry/nextjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiError } from '@/lib/helpers/api-error';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';

const scheduled: (() => Promise<void>)[] = [];
let inRequest = true;

vi.unmock('next/navigation');
vi.mock('next/server', async (original) => ({
  ...(await original<object>()),
  after: (task: () => Promise<void>) => {
    if (!inRequest) {
      throw new Error('`after` was called outside a request scope');
    }
    scheduled.push(task);
  },
}));

const sent: Sentry.Event[] = [];
const fetchMock = vi.fn();

beforeAll(() => {
  // The real SDK with a transport that only records, so the deduplication is the SDK's own.
  Sentry.init({
    dsn: 'https://public@sentry.test/1',
    defaultIntegrations: false,
    // As on the server: the SDK would attach the incoming request to every event.
    integrations: [Sentry.requestDataIntegration()],
    transport: () => ({
      send: async (envelope: unknown[]) => {
        for (const [header, payload] of envelope[1] as [{ type: string }, unknown][]) {
          if (header.type === 'event') {
            sent.push(payload as Sentry.Event);
          }
        }
        return {};
      },
      flush: async () => true,
    }),
  });
});

afterAll(async () => {
  await Sentry.close();
});

beforeEach(() => {
  scheduled.length = 0;
  sent.length = 0;
  inRequest = true;
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async () => Response.json({ repeated: false }));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function runScheduled(): Promise<void> {
  await Promise.all(scheduled.map((task) => task()));
  await Sentry.flush();
}

function post(body = '{"name":"A","password":"hunter2"}'): Request {
  return new Request('https://app.test/api/trips/abc123?email=a@b.nl', {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.1' },
  });
}

async function storedForm(): Promise<{ meta: Record<string, unknown>; request: unknown }> {
  const form = fetchMock.mock.calls[0][1].body as FormData;
  const request = form.get('request') as Blob | null;
  return {
    meta: JSON.parse(form.get('meta') as string),
    request: request && JSON.parse(await request.text()),
  };
}

const ROUTE = '/api/trips/[tripId]';
const SERVER_ERROR = 500;
const UNPROCESSABLE = 422;

describe('withFailedRequestLog', () => {
  it('leaves other answers alone', async () => {
    const answer = NextResponse.json({ error: 'no' }, { status: 409 });
    const handler = withFailedRequestLog(ROUTE, async () => answer);

    expect(await handler()).toBe(answer);
    expect(scheduled).toHaveLength(0);
  });

  it('keeps a handler that is not async not async', () => {
    const answer = NextResponse.json({ ok: true });

    expect(withFailedRequestLog(ROUTE, () => answer)()).toBe(answer);
  });

  it('hands the handler the request itself, body unread, and the context', async () => {
    const request = post();
    const context = { params: Promise.resolve({ tripId: 'abc123' }) };
    const handler = withFailedRequestLog(ROUTE, async (req: Request, ctx: typeof context) => {
      expect(req).toBe(request);
      expect(ctx).toBe(context);
      return NextResponse.json(await req.json(), { status: 422 });
    });

    const response = await handler(request, context);

    expect((await response.json()).name).toBe('A');
    await runScheduled();
    expect((await storedForm()).request).toMatchObject({ json: { name: 'A' } });
  });

  it('stores a 500 with the request and sends the caught error to Sentry once', async () => {
    const cause = new TypeError('duplicate key for jan@example.com');
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) =>
      apiError('Internal server error', SERVER_ERROR, { error: cause, context: 'x' }),
    );

    Sentry.getIsolationScope().setSDKProcessingMetadata({
      normalizedRequest: {
        url: 'https://app.test/api/trips/abc123?email=a@b.nl',
        query_string: 'email=a@b.nl',
        data: '{"password":"hunter2"}',
      },
    });
    Sentry.addBreadcrumb({ message: 'signed in as a@b.nl' });

    await handler(post());
    await runScheduled();

    const { meta, request } = await storedForm();
    expect(meta).toMatchObject({
      method: 'POST',
      route: ROUTE,
      status: 500,
      error_name: 'TypeError',
    });
    expect(request).toMatchObject({
      url_path: '/api/trips/abc123',
      json: { name: 'A', password: '[verwijderd]' },
      response_body: { error: 'Internal server error' },
      error_message: 'TypeError: duplicate key for jan@example.com',
    });
    expect(sent).toHaveLength(1);
    expect(sent[0].exception?.values?.[0]).toMatchObject({
      type: 'TypeError',
      value: 'duplicate key for [email]',
    });
    expect(sent[0].tags).toMatchObject({ reference: meta.reference, route: ROUTE, status: '500' });
    expect(JSON.stringify(sent[0])).not.toMatch(/hunter2|a@b\.nl|abc123/);
    expect(sent[0].request).toBeUndefined();
  });

  it('does not send the body a JSON parse error quotes', async () => {
    const handler = withFailedRequestLog(ROUTE, async (req: Request) => req.json());

    await expect(handler(post('Jan Jansen'))).rejects.toThrow(SyntaxError);
    await runScheduled();

    expect(sent[0].exception?.values?.[0].value).toBe('The body is not valid JSON');
    expect(JSON.stringify(sent[0])).not.toContain('Jansen');
  });

  it('does not send the value a database error quotes', async () => {
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) => {
      noteRouteError(new Error('invalid input syntax for type date: "Jan Jansen"'));
      return new Response('', { status: 500 });
    });

    await handler(post());
    await runScheduled();

    expect(sent[0].exception?.values?.[0].value).toBe(
      'invalid input syntax for type date: [value]',
    );
  });

  it('groups a 500 without a caught error per route and status', async () => {
    const handler = withFailedRequestLog(ROUTE, async () =>
      NextResponse.json({ code: 'INTERNAL' }, { status: 503 }),
    );

    await handler();
    await runScheduled();

    expect(sent).toHaveLength(1);
    expect(sent[0].fingerprint).toEqual(['failed-request', ROUTE, '503']);
    expect(sent[0].tags).toMatchObject({ reason: 'INTERNAL' });
  });

  it.each([
    ['an Error', new Error('boom')],
    ['a plain object', { code: '42P01', details: 'jan' }],
  ])('rethrows %s and reports it once, also after onRequestError', async (_name, thrown) => {
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) => {
      throw thrown;
    });

    await expect(handler(post())).rejects.toBe(thrown);
    Sentry.captureRequestError(
      thrown,
      { path: ROUTE, method: 'POST', headers: {} },
      { routerKind: 'App Router', routePath: ROUTE, routeType: 'route' },
    );
    await runScheduled();

    expect(sent).toHaveLength(1);
    expect(sent[0].tags).toMatchObject({ route: ROUTE, status: '500' });
    expect((await storedForm()).meta).toMatchObject({ status: 500 });
  });

  it("passes Next's redirect and not-found signals through", async () => {
    const { notFound, redirect } = await import('next/navigation');
    for (const signal of [notFound, () => redirect('/x')]) {
      const handler = withFailedRequestLog(ROUTE, async () => {
        signal();
        return NextResponse.json({});
      });

      await expect(handler()).rejects.toHaveProperty('digest');
    }

    expect(scheduled).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it('keeps only the metadata of a 400', async () => {
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) =>
      NextResponse.json({ code: 'VALIDATION_FAILED' }, { status: 400 }),
    );

    await handler(post());
    await runScheduled();

    expect(await storedForm()).toMatchObject({
      meta: { status: 400, reason_code: 'VALIDATION_FAILED' },
      request: null,
    });
    expect(sent).toHaveLength(0);
  });

  it('sends null for metadata the store would refuse', async () => {
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) =>
      NextResponse.json({ code: 'Not a code: a@b.nl' }, { status: 400 }),
    );
    const request = new Request('https://app.test/api/trips/1', {
      headers: { 'x-forwarded-host': 'client.nl/<b>' },
    });

    await handler(request);
    await runScheduled();

    expect((await storedForm()).meta).toMatchObject({ reason_code: null, host: null });
  });

  it('names the address the visitor used behind several proxies', async () => {
    const handler = withFailedRequestLog(
      ROUTE,
      async (_req: Request) => new Response('', { status: 400 }),
    );
    const headers = { 'x-forwarded-host': 'client.nl, book.app.test' };

    await handler(new Request('https://app.test/api/trips/1', { headers }));
    await runScheduled();

    expect((await storedForm()).meta).toMatchObject({ host: 'client.nl' });
  });

  it('says so in the log, without contents, when the store refuses a report', async () => {
    fetchMock.mockImplementation(async () => new Response('', { status: 400 }));
    const handler = withFailedRequestLog(
      ROUTE,
      async (_req: Request) => new Response('', { status: 422 }),
    );

    await handler(post());
    await runScheduled();

    expect(console.error).toHaveBeenCalledExactlyOnceWith('[failed-request] not stored', {
      reference: expect.any(String),
      route: ROUTE,
      status: 422,
    });
  });

  it('warns about a refusal only when the store says it is repeated', async () => {
    fetchMock.mockImplementation(async () => Response.json({ repeated: true }));
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) =>
      NextResponse.json({ code: 'INVALID' }, { status: 422 }),
    );

    await handler(post());
    await runScheduled();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      level: 'warning',
      fingerprint: ['failed-request-repeated', ROUTE, 'INVALID', '422'],
    });
  });

  it('calls the store with the service key and a timeout', async () => {
    await withFailedRequestLog(ROUTE, async () => new Response('', { status: 500 }))();
    await runScheduled();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://db.test/functions/v1/failed-request-store?forceFunctionRegion=eu-central-1',
    );
    expect(init.headers).toEqual({ Authorization: 'Bearer service-key' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('sends nothing to the store without configuration, but still reports to Sentry', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    await withFailedRequestLog(ROUTE, async () => new Response('', { status: 500 }))();
    await runScheduled();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it('never fails or logs the request when the store fails', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    const handler = withFailedRequestLog(ROUTE, async (_req: Request) =>
      NextResponse.json({ error: 'x' }, { status: 422 }),
    );

    expect((await handler(post())).status).toBe(UNPROCESSABLE);
    await expect(runScheduled()).resolves.toBeUndefined();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('hunter2');
  });

  it('does nothing outside a request', async () => {
    inRequest = false;
    const answer = new Response('', { status: 500 });

    expect(await withFailedRequestLog(ROUTE, async () => answer)()).toBe(answer);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });
});
