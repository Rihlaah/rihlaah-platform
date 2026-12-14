import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { enableChaosEnv } from './chaos-test-helpers';

const FAULT_TTL_MS = 60_000;

const stripeConstructor = vi.hoisted(() => vi.fn());
const createFetchHttpClient = vi.hoisted(() => vi.fn(() => ({ marker: 'chaos-http-client' })));
vi.mock('stripe', () => {
  class FakeStripe {
    static createFetchHttpClient = createFetchHttpClient;
    constructor(...args: unknown[]) {
      stripeConstructor(...args);
    }
  }
  return { default: FakeStripe };
});

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

beforeEach(() => {
  vi.resetModules();
  stripeConstructor.mockClear();
  createFetchHttpClient.mockClear();
  rpc.mockReset();
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
  vi.stubEnv('RESEND_API_KEY', 're_test_key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('chaos disabled: the old code path', () => {
  beforeEach(() => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
  });

  // UC-CHAOS-011/013: a hung Stripe call ends after 8 s and one click makes no
  // automatic retries, so the booking page answers well within 15 s.
  it('builds the booking Stripe client with a short timeout and no retries', async () => {
    const { getBookingStripeClient } =
      await import('@/lib/services/payments/stripe-checkout-adapter');
    getBookingStripeClient();
    expect(stripeConstructor).toHaveBeenCalledWith('sk_test_x', {
      apiVersion: '2026-08-26.dahlia',
      timeout: 8_000,
      maxNetworkRetries: 0,
    });
    expect(createFetchHttpClient).not.toHaveBeenCalled();
  });

  it('calls the global fetch for Mollie', async () => {
    const globalFetch = vi.fn(async () => new Response('{"ok":true}'));
    vi.stubGlobal('fetch', globalFetch);
    const { mollieFetch } = await import('@/lib/services/payments/mollie/client');
    await mollieFetch('/v2/payments', { token: 't' });
    expect(globalFetch).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('leaves the Resend emails object untouched and makes no lookup', async () => {
    const { withChaosFaults } = await import('@/lib/chaos/chaos-resend');
    const emails = { send: vi.fn() } as never;
    expect(withChaosFaults(emails)).toBe(emails);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('does not enter an AsyncLocalStorage scope', async () => {
    const { runWithChaosScope, currentChaosScope } = await import('@/lib/chaos/chaos-scope');
    const seen = runWithChaosScope({ organizationId: 'o' }, () => currentChaosScope());
    expect(seen).toBeUndefined();
  });
});

describe('chaos enabled', () => {
  beforeEach(() => {
    enableChaosEnv();
  });

  it('passes a chaos fetch to the booking Stripe client only', async () => {
    const { getBookingStripeClient } =
      await import('@/lib/services/payments/stripe-checkout-adapter');
    getBookingStripeClient();
    expect(createFetchHttpClient).toHaveBeenCalledTimes(1);
    expect(stripeConstructor).toHaveBeenCalledWith('sk_test_x', {
      apiVersion: '2026-08-26.dahlia',
      timeout: 8_000,
      maxNetworkRetries: 0,
      httpClient: { marker: 'chaos-http-client' },
    });
  });

  it('routes Mollie through the chaos fetch (a fault short-circuits the real call)', async () => {
    const globalFetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', globalFetch);
    const fault = {
      id: 'f',
      run_id: 'run-abc',
      org_ids: ['org-1'],
      target: 'mollie',
      kind: 'error',
      status: 500,
      rate: 1,
      latency_ms: null,
      expires_at: new Date(Date.now() + FAULT_TTL_MS).toISOString(),
    };
    rpc.mockResolvedValue({ data: [fault], error: null });
    const { mollieFetch } = await import('@/lib/services/payments/mollie/client');
    const { runWithChaosScope } = await import('@/lib/chaos/chaos-scope');

    await expect(
      runWithChaosScope({ organizationId: 'org-1' }, () =>
        mollieFetch('/v2/payments', { token: 't' }),
      ),
    ).rejects.toThrow('Mollie is unavailable (500)');
    expect(globalFetch).not.toHaveBeenCalled();
  });
});
