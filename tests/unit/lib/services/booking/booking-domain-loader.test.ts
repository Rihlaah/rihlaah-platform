import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #807: the cached read of site_booking_hosts().

const CACHE_MS = 60_000;
const RETRY_MS = 5000;
const MAX_AGE_MS = 15 * 60_000;
const FIRST_WAIT_MS = 1000;
const rpc = vi.fn();
const after = vi.fn();
const sendAlert = vi.fn(async () => {});

vi.mock('next/server', () => ({ after }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: (name: string) => ({ abortSignal: () => rpc(name) }) }),
}));

const ACME = { host: 'boeken.acme.nl', organization_slug: 'acme' };
const answer = (rows: unknown) => ({ data: rows, error: null, status: 200 });
const failure = { data: null, error: { code: '57014', message: 'timeout' }, status: 500 };
const missing = { data: null, error: { code: 'PGRST202', message: 'not found' }, status: 404 };

async function load() {
  const loader = await import('@/lib/services/booking/booking-domain-loader');
  const utils = await import('@/lib/utils/booking-domain-utils');
  return { ...loader, ...utils };
}

type App = Awaited<ReturnType<typeof load>>;

/** Lets a refresh that runs behind the answer finish. */
const settle = () => vi.advanceTimersByTimeAsync(0);

/** A request after `ms`, then the next one, which sees what the first one refreshed. */
async function requestAfter(app: App, ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await app.ensureBookingDomainsLoaded();
  await settle();
  await app.ensureBookingDomainsLoaded();
}

beforeEach(() => {
  vi.resetModules();
  rpc.mockReset();
  after.mockReset();
  sendAlert.mockClear();
  vi.useFakeTimers();
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('ensureBookingDomainsLoaded', () => {
  it('registers the hosts of the database, lower-cased', async () => {
    rpc.mockResolvedValue(answer([{ host: 'Boeken.Acme.nl', organization_slug: 'acme' }]));
    const app = await load();

    await app.ensureBookingDomainsLoaded();

    expect(rpc).toHaveBeenCalledWith('site_booking_hosts');
    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
  });

  it('reads once per 60 seconds, also for requests that arrive together', async () => {
    rpc.mockResolvedValue(answer([ACME]));
    const app = await load();

    await Promise.all([app.ensureBookingDomainsLoaded(), app.ensureBookingDomainsLoaded()]);
    vi.advanceTimersByTime(CACHE_MS - 1000);
    await app.ensureBookingDomainsLoaded();
    expect(rpc).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_000);
    await app.ensureBookingDomainsLoaded();
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it('drops a host that a later good read no longer has', async () => {
    rpc.mockResolvedValueOnce(answer([ACME])).mockResolvedValue(answer([]));
    const app = await load();
    await app.ensureBookingDomainsLoaded();

    await requestAfter(app, CACHE_MS);

    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);
  });

  it('answers from the list it has while it refreshes behind the answer', async () => {
    rpc.mockResolvedValueOnce(answer([ACME]));
    const app = await load();
    await app.ensureBookingDomainsLoaded();
    rpc.mockReturnValue(new Promise(() => {}));

    await vi.advanceTimersByTimeAsync(CACHE_MS);
    await app.ensureBookingDomainsLoaded();

    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(after).toHaveBeenLastCalledWith(expect.any(Promise));
  });

  it('hands the refresh to the keep-alive of the caller', async () => {
    rpc.mockResolvedValue(answer([ACME]));
    const app = await load();
    const keepAlive = vi.fn();

    await app.ensureBookingDomainsLoaded(keepAlive);

    expect(keepAlive).toHaveBeenCalledWith(expect.any(Promise));
    expect(after).not.toHaveBeenCalled();
  });

  it('waits for the refresh where nothing can keep it alive', async () => {
    rpc.mockResolvedValueOnce(answer([ACME])).mockResolvedValue(answer([]));
    after.mockImplementation(() => {
      throw new Error('outside a request scope');
    });
    const app = await load();
    await app.ensureBookingDomainsLoaded();

    await vi.advanceTimersByTimeAsync(CACHE_MS);
    await app.ensureBookingDomainsLoaded();

    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);
  });

  it('waits at most 1 second for the very first load', async () => {
    rpc.mockReturnValue(new Promise(() => {}));
    const app = await load();
    const done = vi.fn();

    void app.ensureBookingDomainsLoaded().then(done);
    await vi.advanceTimersByTimeAsync(FIRST_WAIT_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(done).toHaveBeenCalled();
    expect(app.hasBookingDomainList()).toBe(false);
  });

  it('reads a fresh list first after a quiet period longer than the maximum age', async () => {
    rpc.mockResolvedValue(answer([ACME]));
    const app = await load();
    await app.ensureBookingDomainsLoaded();

    await vi.advanceTimersByTimeAsync(MAX_AGE_MS);
    await app.ensureBookingDomainsLoaded();

    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
    expect(sendAlert).not.toHaveBeenCalled();
  });

  it.each([
    ['an error answer', () => rpc.mockResolvedValue(failure)],
    ['a thrown error', () => rpc.mockRejectedValue(new Error('network'))],
    ['an unreadable answer', () => rpc.mockResolvedValue(answer(null))],
    ['a function that disappeared', () => rpc.mockResolvedValue(missing)],
  ])('keeps the last good list after %s', async (_name, breakTheRead) => {
    rpc.mockResolvedValueOnce(answer([ACME]));
    const app = await load();
    await app.ensureBookingDomainsLoaded();
    breakTheRead();

    await requestAfter(app, CACHE_MS);

    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
    expect(console.error).toHaveBeenCalled();
  });

  it.each([
    ['errors', failure],
    ['a missing function', missing],
  ])('drops the database hosts after 15 minutes of %s, and reports once', async (_name, bad) => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
    rpc.mockResolvedValueOnce(answer([ACME])).mockResolvedValue(bad);
    const app = await load();
    await app.ensureBookingDomainsLoaded();

    await requestAfter(app, CACHE_MS);
    await requestAfter(app, MAX_AGE_MS - CACHE_MS - 1);
    expect(app.isBookingHost('boeken.acme.nl')).toBe(true);
    expect(sendAlert).not.toHaveBeenCalled();

    await requestAfter(app, 1);
    await requestAfter(app, RETRY_MS);

    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);
    expect(app.customBookingDomainOrg('product.env.nl')).toBe('env-org');
    expect(app.hasBookingDomainList()).toBe(false);
    expect(sendAlert).toHaveBeenCalledTimes(1);
  });

  it('reports the next outage again', async () => {
    rpc.mockResolvedValueOnce(answer([ACME])).mockResolvedValue(failure);
    const app = await load();
    await app.ensureBookingDomainsLoaded();
    await requestAfter(app, CACHE_MS);
    await requestAfter(app, MAX_AGE_MS);
    rpc.mockResolvedValue(answer([ACME]));
    await requestAfter(app, RETRY_MS);
    expect(app.isBookingHost('boeken.acme.nl')).toBe(true);
    rpc.mockResolvedValue(failure);

    await requestAfter(app, CACHE_MS);
    await requestAfter(app, MAX_AGE_MS);

    expect(sendAlert).toHaveBeenCalledTimes(2);
  });

  it('adds nothing when the first read fails, and retries after 5 seconds', async () => {
    rpc.mockResolvedValueOnce(failure).mockResolvedValue(answer([ACME]));
    const app = await load();

    await expect(app.ensureBookingDomainsLoaded()).resolves.toBeUndefined();
    await app.ensureBookingDomainsLoaded();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);
    expect(app.hasBookingDomainList()).toBe(false);

    await requestAfter(app, RETRY_MS);
    expect(app.isBookingHost('boeken.acme.nl')).toBe(true);
  });

  it('treats a missing function as an empty database list and keeps the environment', async () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
    rpc.mockResolvedValue(missing);
    const app = await load();

    await app.ensureBookingDomainsLoaded();
    await app.ensureBookingDomainsLoaded();

    expect(app.customBookingDomainOrg('product.env.nl')).toBe('env-org');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('lets the database win over the environment for the same host', async () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'boeken.acme.nl=old-org');
    rpc.mockResolvedValue(answer([ACME]));
    const app = await load();

    await app.ensureBookingDomainsLoaded();

    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
  });
});
