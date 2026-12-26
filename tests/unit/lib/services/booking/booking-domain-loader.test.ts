import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #807: the cached read of site_booking_hosts().

const CACHE_MS = 60_000;
const RETRY_MS = 5000;
const rpc = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: (name: string) => ({ abortSignal: () => rpc(name) }) }),
}));

const ACME = { host: 'boeken.acme.nl', organization_slug: 'acme' };
const answer = (rows: unknown) => ({ data: rows, error: null, status: 200 });
const failure = { data: null, error: { code: '57014', message: 'timeout' }, status: 500 };
const missing = { data: null, error: { code: 'PGRST202', message: 'not found' }, status: 404 };

async function load() {
  const { ensureBookingDomainsLoaded } =
    await import('@/lib/services/booking/booking-domain-loader');
  const utils = await import('@/lib/utils/booking-domain-utils');
  return { ensureBookingDomainsLoaded, ...utils };
}

beforeEach(() => {
  vi.resetModules();
  rpc.mockReset();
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
  });

  it('drops a host that a later good read no longer has', async () => {
    rpc.mockResolvedValueOnce(answer([ACME])).mockResolvedValue(answer([]));
    const app = await load();

    await app.ensureBookingDomainsLoaded();
    vi.advanceTimersByTime(CACHE_MS);
    await app.ensureBookingDomainsLoaded();

    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);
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

    vi.advanceTimersByTime(CACHE_MS);
    await app.ensureBookingDomainsLoaded();

    expect(app.customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
  });

  it('adds nothing when the first read fails, and retries after 5 seconds', async () => {
    rpc.mockResolvedValueOnce(failure).mockResolvedValue(answer([ACME]));
    const app = await load();

    await expect(app.ensureBookingDomainsLoaded()).resolves.toBeUndefined();
    await app.ensureBookingDomainsLoaded();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(app.isBookingHost('boeken.acme.nl')).toBe(false);

    vi.advanceTimersByTime(RETRY_MS);
    await app.ensureBookingDomainsLoaded();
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
