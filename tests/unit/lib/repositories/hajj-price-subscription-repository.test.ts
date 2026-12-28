import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #764: who waits for the prices, and who was mailed.

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), update: vi.fn(), in: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.rpc, from: mocks.from }),
}));

const { claimHajjPriceSubscribers, countWaitingForHajjPrices, releaseHajjPriceSubscribers } =
  await import('@/lib/repositories/hajj-price-subscription-repository');

const WAITING = 3;
const LIMIT = 10;

function countingClient(answer: { count: number | null; error: { message: string } | null }) {
  const is = vi.fn().mockResolvedValue(answer);
  const eq = vi.fn(() => ({ is }));
  const client = { from: vi.fn(() => ({ select: () => ({ eq }) })) };
  return { client: client as never, eq, is };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.update.mockReturnValue({ in: mocks.in });
  mocks.in.mockResolvedValue({ error: null });
});

describe('countWaitingForHajjPrices', () => {
  it('counts the addresses of the season that were not mailed', async () => {
    const { client, eq, is } = countingClient({ count: WAITING, error: null });

    expect(await countWaitingForHajjPrices(client, 'season-1')).toBe(WAITING);
    expect(eq).toHaveBeenCalledWith('season_id', 'season-1');
    expect(is).toHaveBeenCalledWith('notified_at', null);
  });

  it('fails when the number cannot be read', async () => {
    const { client } = countingClient({ count: null, error: { message: 'down' } });

    await expect(countWaitingForHajjPrices(client, 'season-1')).rejects.toThrow('down');
  });
});

describe('claiming and releasing', () => {
  it('claims the next addresses of the season', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ id: 'p1', email: 'a@example.com' }], error: null });

    expect(await claimHajjPriceSubscribers('season-1', LIMIT)).toHaveLength(1);
    expect(mocks.rpc).toHaveBeenCalledWith('rpc_claim_hajj_price_subscriptions', {
      p_season_id: 'season-1',
      p_limit: LIMIT,
    });
  });

  it('lets only the given addresses wait again', async () => {
    await releaseHajjPriceSubscribers([]);
    expect(mocks.from).not.toHaveBeenCalled();

    await releaseHajjPriceSubscribers(['p1']);
    expect(mocks.update).toHaveBeenCalledWith({ notified_at: null });
    expect(mocks.in).toHaveBeenCalledWith('id', ['p1']);
  });
});
