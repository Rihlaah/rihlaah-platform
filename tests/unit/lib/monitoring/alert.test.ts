import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── sendAlert (card #156) ────────────────────────────────────────────────────
// Posts to the backend `alert-ingest` Edge Function. Must be a silent no-op
// when env vars are missing and must never throw, since a broken alert path
// can never be allowed to break the business path calling it.

const SUPABASE_URL = 'https://project.supabase.co';
const ALERT_INGEST_SECRET = 'test-alert-secret';
const ALERT_TIMEOUT_MS = 10_000;

async function importAlertModule() {
  return import('@/lib/monitoring/alert');
}

function mockFetch(impl: (...args: unknown[]) => unknown) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockOkFetch() {
  return mockFetch(async () => ({ ok: true, status: 202 }) as Response);
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  vi.stubEnv('ALERT_INGEST_SECRET', ALERT_INGEST_SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sendAlert', () => {
  it('posts to <SUPABASE_URL>/functions/v1/alert-ingest with the secret header', async () => {
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${SUPABASE_URL}/functions/v1/alert-ingest?forceFunctionRegion=eu-central-1`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['x-alert-secret']).toBe(ALERT_INGEST_SECRET);
  });

  it('sends the option shape as camelCase matching the alert-ingest contract', async () => {
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await sendAlert({
      severity: 'P2',
      eventKey: 'api.pilgrims.update.unhandled',
      title: 'Failed to update pilgrim',
      message: 'RPC threw',
      context: { rpc: 'update_pilgrim' },
      bookingId: 'booking-1',
      organizationId: 'org-1',
      tripId: 'trip-1',
      dedupKey: 'pilgrims-update',
      dedupWindowMinutes: 15,
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      severity: 'P2',
      eventKey: 'api.pilgrims.update.unhandled',
      title: 'Failed to update pilgrim',
      message: 'RPC threw',
      context: { rpc: 'update_pilgrim' },
      bookingId: 'booking-1',
      organizationId: 'org-1',
      tripId: 'trip-1',
      dedupKey: 'pilgrims-update',
      dedupWindowMinutes: 15,
    });
  });

  it('never sends a source field — the backend forces it to platform', async () => {
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body).not.toHaveProperty('source');
  });

  it('defaults context to an empty object when omitted', async () => {
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await sendAlert({ severity: 'P3', eventKey: 'api.trips.create.unhandled', title: 'Boom' });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.context).toEqual({});
  });

  it('is a silent no-op when NEXT_PUBLIC_SUPABASE_URL is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await expect(
      sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' }),
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is a silent no-op when ALERT_INGEST_SECRET is missing', async () => {
    vi.stubEnv('ALERT_INGEST_SECRET', '');
    const fetchMock = mockOkFetch();
    const { sendAlert } = await importAlertModule();

    await expect(
      sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' }),
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws when fetch rejects', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch(async () => {
      throw new Error('network down');
    });
    const { sendAlert } = await importAlertModule();

    await expect(
      sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' }),
    ).resolves.toBeUndefined();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('never throws when the response is a non-2xx status', async () => {
    mockFetch(async () => ({ ok: false, status: 500 }) as Response);
    const { sendAlert } = await importAlertModule();

    await expect(
      sendAlert({ severity: 'P1', eventKey: 'api.booking.create.unhandled', title: 'Boom' }),
    ).resolves.toBeUndefined();
  });

  it('aborts the request after the timeout window', async () => {
    vi.useFakeTimers();
    mockFetch(
      (_url: unknown, init: unknown) =>
        new Promise((_resolve, reject) => {
          // Mirrors real fetch: rejects once the AbortController fires.
          (init as RequestInit).signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );
    const { sendAlert } = await importAlertModule();

    const pending = sendAlert({
      severity: 'P1',
      eventKey: 'api.booking.create.unhandled',
      title: 'Boom',
    });

    await vi.advanceTimersByTimeAsync(ALERT_TIMEOUT_MS);
    await expect(pending).resolves.toBeUndefined();

    vi.useRealTimers();
  });
});
