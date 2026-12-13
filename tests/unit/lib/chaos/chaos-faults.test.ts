import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { matchFault, resetChaosFaultCache } from '@/lib/chaos/chaos-faults';
import { runWithChaosScope } from '@/lib/chaos/chaos-scope';

import { enableChaosEnv, makeFault, ORG_ID, OTHER_ORG_ID } from './chaos-test-helpers';

const RATE = 0.25;
const RATE_ROLL_HIT = 0.2;
const RATE_ROLL_MISS = 0.3;
const PAST_CACHE_TTL_MS = 5_001;
const PAST_LOOKUP_TIMEOUT_MS = 501;

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const inScope = <T>(organizationId: string, run: () => T) =>
  runWithChaosScope({ organizationId }, run);

beforeEach(() => {
  enableChaosEnv();
  resetChaosFaultCache();
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [makeFault()], error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('matchFault', () => {
  it('matches a fault whose org_ids contain the scope organisation', async () => {
    const fault = await inScope(ORG_ID, () => matchFault('stripe'));
    expect(fault?.id).toBe('fault-1');
    expect(rpc).toHaveBeenCalledWith('fn_chaos_active');
  });

  it('does not match another organisation', async () => {
    expect(await inScope(OTHER_ORG_ID, () => matchFault('stripe'))).toBeNull();
  });

  it('does not match another target', async () => {
    expect(await inScope(ORG_ID, () => matchFault('mollie'))).toBeNull();
  });

  it('does not match an expired fault', async () => {
    const expired = makeFault({ expires_at: new Date(Date.now() - 1000).toISOString() });
    rpc.mockResolvedValue({ data: [expired], error: null });
    expect(await inScope(ORG_ID, () => matchFault('stripe'))).toBeNull();
  });

  it('does a lookup only inside a scope', async () => {
    expect(await matchFault('stripe')).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('lets the rate decide', async () => {
    rpc.mockResolvedValue({ data: [makeFault({ rate: RATE })], error: null });
    vi.spyOn(Math, 'random').mockReturnValueOnce(RATE_ROLL_HIT).mockReturnValueOnce(RATE_ROLL_MISS);
    expect(await inScope(ORG_ID, () => matchFault('stripe'))).not.toBeNull();
    expect(await inScope(ORG_ID, () => matchFault('stripe'))).toBeNull();
  });
});

describe('lookup cache and fail-open', () => {
  it('caches the lookup for 5 seconds', async () => {
    vi.useFakeTimers();
    await inScope(ORG_ID, () => matchFault('stripe'));
    await inScope(ORG_ID, () => matchFault('stripe'));
    expect(rpc).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(PAST_CACHE_TTL_MS);
    await inScope(ORG_ID, () => matchFault('stripe'));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('fails open on an rpc error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect(await inScope(ORG_ID, () => matchFault('stripe'))).toBeNull();
  });

  it('fails open when the rpc rejects', async () => {
    rpc.mockRejectedValue(new Error('network'));
    expect(await inScope(ORG_ID, () => matchFault('stripe'))).toBeNull();
  });

  it('fails open when the lookup takes longer than 500 ms', async () => {
    vi.useFakeTimers();
    rpc.mockReturnValue(new Promise(() => undefined));
    const pending = inScope(ORG_ID, () => matchFault('stripe'));
    await vi.advanceTimersByTimeAsync(PAST_LOOKUP_TIMEOUT_MS);
    expect(await pending).toBeNull();
  });
});
