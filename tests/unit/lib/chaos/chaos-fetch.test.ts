import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetChaosFaultCache } from '@/lib/chaos/chaos-faults';
import { chaosFetch } from '@/lib/chaos/chaos-fetch';
import { runWithChaosScope } from '@/lib/chaos/chaos-scope';

import { enableChaosEnv, makeFault, ORG_ID } from './chaos-test-helpers';

import type { ChaosFault } from '@/lib/chaos/chaos-faults';

const HTTP_OK = 200;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;
const HTTP_UNAVAILABLE = 503;
const TIMEOUT_DELAY_MS = 4000;
const LATENCY_DELAY_MS = 1500;
const LONG_DELAY_MS = 60_000;
const PAST_HIT_TIMEOUT_MS = 501;

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const realResponse = () => new Response('real', { status: 200 });
let realFetch: ReturnType<typeof vi.fn<typeof fetch>>;

function armFault(overrides: Partial<ChaosFault>): void {
  const fault = makeFault(overrides);
  rpc.mockImplementation((name: string) =>
    Promise.resolve(name === 'fn_chaos_active' ? { data: [fault], error: null } : { error: null }),
  );
}

const call = (init?: RequestInit) =>
  runWithChaosScope({ organizationId: ORG_ID }, () =>
    chaosFetch('stripe', realFetch)('https://api.stripe.com/v1/x', init),
  );

beforeEach(() => {
  enableChaosEnv();
  resetChaosFaultCache();
  rpc.mockReset();
  realFetch = vi.fn<typeof fetch>(async () => realResponse());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('chaosFetch', () => {
  it('returns the given fetch itself when disabled', () => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
    expect(chaosFetch('stripe', realFetch)).toBe(realFetch);
  });

  it('defaults to the global fetch when disabled', () => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
    expect(chaosFetch('stripe')).toBe(fetch);
  });

  it('passes through when no fault matches', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const response = await call();
    expect(await response.text()).toBe('real');
    expect(realFetch).toHaveBeenCalledTimes(1);
  });

  it('error: resolves a 503 by default with the chaos header', async () => {
    armFault({ kind: 'error' });
    const response = await call();
    expect(response.status).toBe(HTTP_UNAVAILABLE);
    expect(response.headers.get('x-chaos-fault')).toBe('stripe:error');
    expect(await response.json()).toEqual({ error: 'chaos', target: 'stripe' });
    expect(realFetch).not.toHaveBeenCalled();
  });

  it('error: uses the configured status', async () => {
    armFault({ kind: 'error', status: HTTP_SERVER_ERROR });
    expect((await call()).status).toBe(HTTP_SERVER_ERROR);
  });

  it('rate_limit: resolves 429 with Retry-After', async () => {
    armFault({ kind: 'rate_limit' });
    const response = await call();
    expect(response.status).toBe(HTTP_TOO_MANY_REQUESTS);
    expect(response.headers.get('retry-after')).toBe('1');
  });

  it('malformed: resolves 200 html', async () => {
    armFault({ kind: 'malformed' });
    const response = await call();
    expect(response.status).toBe(HTTP_OK);
    expect(response.headers.get('content-type')).toBe('text/html');
    expect(await response.text()).toBe('<html><body>chaos</body></html>');
  });

  it('timeout: rejects with a TimeoutError after the delay', async () => {
    vi.useFakeTimers();
    armFault({ kind: 'timeout', latency_ms: TIMEOUT_DELAY_MS });
    const pending = call();
    const assertion = expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(TIMEOUT_DELAY_MS + 1);
    await assertion;
    expect(realFetch).not.toHaveBeenCalled();
  });

  it('timeout: stops waiting when the caller aborts', async () => {
    armFault({ kind: 'timeout', latency_ms: LONG_DELAY_MS });
    const controller = new AbortController();
    const pending = call({ signal: controller.signal });
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(rpc).toHaveBeenCalled());
    controller.abort();
    await assertion;
  });

  it('latency: waits, then does the real call', async () => {
    vi.useFakeTimers();
    armFault({ kind: 'latency', latency_ms: LATENCY_DELAY_MS });
    const pending = call();
    await vi.advanceTimersByTimeAsync(LATENCY_DELAY_MS - 1);
    expect(realFetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(await (await pending).text()).toBe('real');
  });

  it('does not touch a call outside a scope', async () => {
    armFault({ kind: 'error' });
    const response = await chaosFetch('stripe', realFetch)('https://x');
    expect(await response.text()).toBe('real');
  });
});

describe('hit recording', () => {
  it('records a hit when a fault fires', async () => {
    armFault({ kind: 'error' });
    await call();
    expect(rpc).toHaveBeenCalledWith('fn_chaos_record_hit', { p_id: 'fault-1' });
  });

  it('does not record a hit when nothing fires', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await call();
    expect(rpc).not.toHaveBeenCalledWith('fn_chaos_record_hit', expect.anything());
  });

  it('ignores a failing hit recording', async () => {
    const fault = makeFault({ kind: 'error' });
    rpc.mockImplementation((name: string) =>
      name === 'fn_chaos_active'
        ? Promise.resolve({ data: [fault], error: null })
        : Promise.reject(new Error('down')),
    );
    expect((await call()).status).toBe(HTTP_UNAVAILABLE);
  });

  it('waits at most 500 ms for the hit recording', async () => {
    vi.useFakeTimers();
    const fault = makeFault({ kind: 'error' });
    rpc.mockImplementation((name: string) =>
      name === 'fn_chaos_active'
        ? Promise.resolve({ data: [fault], error: null })
        : new Promise(() => undefined),
    );
    const pending = call();
    await vi.advanceTimersByTimeAsync(PAST_HIT_TIMEOUT_MS);
    expect((await pending).status).toBe(HTTP_UNAVAILABLE);
  });
});

describe('malformed fault lookup fails open', () => {
  const malformedPayloads: Array<[string, unknown]> = [
    ['org_ids null', [makeFault({ org_ids: null as unknown as string[] })]],
    ['a non-object row', [null, 'junk', true]],
    ['data as a non-array object', { not: 'an array' }],
  ];

  it.each(malformedPayloads)('proceeds with the real fetch for %s', async (_name, data) => {
    rpc.mockResolvedValue({ data, error: null });
    const response = await call();
    expect(await response.text()).toBe('real');
    expect(realFetch).toHaveBeenCalledTimes(1);
  });
});
