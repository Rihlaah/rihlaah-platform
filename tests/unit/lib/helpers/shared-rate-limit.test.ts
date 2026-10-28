import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type RpcAnswer = { data: unknown; error: { message: string } | null };

const rpcMock = vi.fn<(name: string, args: Record<string, unknown>) => Promise<RpcAnswer>>();
let adminAvailable = true;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    if (!adminAvailable) {
      throw new Error('Missing Supabase environment variables');
    }
    return { rpc: rpcMock };
  },
}));

const WINDOW_SECONDS = 900;
const LIMIT = 10;
const RETRY_AFTER = 42;
const HTTP_TOO_MANY_REQUESTS = 429;
const MISSING_FUNCTION = { data: null, error: { message: 'Could not find the function' } };

function input(clientIp = '203.0.113.7') {
  return { bucket: 'checkout', clientIp, limit: LIMIT, windowSeconds: WINDOW_SECONDS };
}

async function importLimiter() {
  return import('@/lib/helpers/shared-rate-limit');
}

beforeEach(() => {
  adminAvailable = true;
  rpcMock.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('consumeSharedRateLimit (card #297, PLAT-607)', () => {
  it('uses the contract RPC with a hashed key and its retry-after', async () => {
    rpcMock.mockResolvedValue({
      data: [{ allowed: false, retry_after_seconds: RETRY_AFTER }],
      error: null,
    });
    const { consumeSharedRateLimit, hashClientIp } = await importLimiter();

    const decision = await consumeSharedRateLimit(input());

    expect(decision).toEqual({ allowed: false, retryAfterSeconds: RETRY_AFTER });
    const args = rpcMock.mock.calls[0][1];
    expect(args).toEqual({
      p_key: `checkout:${hashClientIp('203.0.113.7')}`,
      p_limit: LIMIT,
      p_window_seconds: WINDOW_SECONDS,
    });
    expect(JSON.stringify(args)).not.toContain('203.0.113.7');
  });

  it('falls back to the card #252 RPC when the contract RPC does not exist', async () => {
    rpcMock.mockResolvedValueOnce(MISSING_FUNCTION).mockResolvedValueOnce({
      data: false,
      error: null,
    });
    const { consumeSharedRateLimit, hashClientIp } = await importLimiter();

    const decision = await consumeSharedRateLimit(input());

    expect(decision).toEqual({ allowed: false, retryAfterSeconds: WINDOW_SECONDS });
    expect(rpcMock.mock.calls[1][1]).toEqual({
      p_bucket: 'checkout',
      p_key_hash: hashClientIp('203.0.113.7'),
      p_limit: LIMIT,
      p_window_seconds: WINDOW_SECONDS,
    });
  });

  it('falls back to the in-memory limiter and logs when the database is unreachable', async () => {
    adminAvailable = false;
    const { consumeSharedRateLimit } = await importLimiter();

    const decision = await consumeSharedRateLimit(input('198.51.100.1'));

    expect(decision.allowed).toBe(true);
    expect(console.error).toHaveBeenCalledWith(
      '[rate-limit] shared limiter failed, using the in-memory fallback',
      expect.objectContaining({ bucket: 'checkout' }),
    );
  });

  it('blocks in memory after the limit when both RPCs fail', async () => {
    rpcMock.mockResolvedValue(MISSING_FUNCTION);
    const { consumeSharedRateLimit } = await importLimiter();

    const decisions = [];
    for (let hit = 0; hit <= LIMIT; hit++) {
      decisions.push(await consumeSharedRateLimit(input('198.51.100.2')));
    }

    expect(decisions.slice(0, LIMIT).every((decision) => decision.allowed)).toBe(true);
    expect(decisions[LIMIT].allowed).toBe(false);
  });
});

describe('rateLimitedResponse', () => {
  it('answers 429 RATE_LIMITED with the seconds in the Dutch text and Retry-After', async () => {
    const { rateLimitedResponse } = await importLimiter();

    const response = rateLimitedResponse(RETRY_AFTER);

    expect(response.status).toBe(HTTP_TOO_MANY_REQUESTS);
    expect(response.headers.get('Retry-After')).toBe(String(RETRY_AFTER));
    expect(await response.json()).toEqual({
      code: 'RATE_LIMITED',
      error: `Te veel verzoeken. Probeer het over ${RETRY_AFTER} seconden opnieuw.`,
      retry_after_seconds: RETRY_AFTER,
    });
  });
});
