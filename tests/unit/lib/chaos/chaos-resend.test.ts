import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetChaosFaultCache } from '@/lib/chaos/chaos-faults';
import { withChaosFaults } from '@/lib/chaos/chaos-resend';
import { runWithChaosScope } from '@/lib/chaos/chaos-scope';

import { enableChaosEnv, makeFault, ORG_ID } from './chaos-test-helpers';

import type { ChaosFault } from '@/lib/chaos/chaos-faults';
import type { Resend } from 'resend';

const TIMEOUT_DELAY_MS = 3000;

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const send = vi.fn(async () => ({ data: { id: 'real-id' }, error: null }));
const get = vi.fn();
const emails = { send, get } as unknown as Resend['emails'];
const payload = { from: 'a@b.nl', to: 'c@d.nl', subject: 's', html: 'x' };

function armFault(overrides: Partial<ChaosFault>): void {
  const fault = makeFault({ target: 'resend', ...overrides });
  rpc.mockImplementation((name: string) =>
    Promise.resolve(name === 'fn_chaos_active' ? { data: [fault], error: null } : { error: null }),
  );
}

const sendInScope = () =>
  runWithChaosScope({ organizationId: ORG_ID }, () => withChaosFaults(emails).send(payload));

beforeEach(() => {
  enableChaosEnv();
  resetChaosFaultCache();
  rpc.mockReset();
  send.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('withChaosFaults', () => {
  it('returns the very same emails object when disabled', () => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
    expect(withChaosFaults(emails)).toBe(emails);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('error: resolves { data: null, error } without sending', async () => {
    armFault({ kind: 'error', status: 502 });
    const result = await sendInScope();
    expect(result.data).toBeNull();
    expect(result.error).toMatchObject({ statusCode: 502 });
    expect(send).not.toHaveBeenCalled();
  });

  it('rate_limit: resolves a 429 error', async () => {
    armFault({ kind: 'rate_limit' });
    expect((await sendInScope()).error).toMatchObject({ statusCode: 429 });
  });

  it('timeout: rejects with a TimeoutError after the delay', async () => {
    vi.useFakeTimers();
    armFault({ kind: 'timeout', latency_ms: TIMEOUT_DELAY_MS });
    const pending = sendInScope();
    const assertion = expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(TIMEOUT_DELAY_MS + 1);
    await assertion;
    expect(send).not.toHaveBeenCalled();
  });

  it('passes through when no fault matches', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await sendInScope()).data).toEqual({ id: 'real-id' });
    expect(send).toHaveBeenCalledWith(payload);
  });

  it('passes other methods through, bound to the real client', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await runWithChaosScope({ organizationId: ORG_ID }, async () => {
      await (withChaosFaults(emails) as unknown as { get: (id: string) => unknown }).get('1');
    });
    expect(get).toHaveBeenCalledWith('1');
  });
});

describe('malformed fault lookup fails open', () => {
  const malformedPayloads: Array<[string, unknown]> = [
    ['org_ids null', [makeFault({ target: 'resend', org_ids: null as unknown as string[] })]],
    ['a non-object row', [null, 'junk', true]],
    ['data as a non-array object', { not: 'an array' }],
  ];

  it.each(malformedPayloads)('calls the real send once for %s', async (_name, data) => {
    rpc.mockResolvedValue({ data, error: null });
    expect((await sendInScope()).data).toEqual({ id: 'real-id' });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
