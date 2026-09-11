import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── isTableReachable (card #156 health endpoints) ────────────────────────────
// A cheap service-role read used by /api/health/{booking,organizer,admin} to
// prove the DB is reachable, without ever exposing row data.

const limitMock = vi.fn();
const selectMock = vi.fn(() => ({ limit: limitMock }));
const fromMock = vi.fn(() => ({ select: selectMock }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

async function importHealthCheck() {
  return import('@/lib/monitoring/health-check');
}

beforeEach(() => {
  fromMock.mockClear();
  selectMock.mockClear();
  limitMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('isTableReachable', () => {
  it('returns true when the read succeeds', async () => {
    limitMock.mockResolvedValue({ data: [{ id: '1' }], error: null });
    const { isTableReachable } = await importHealthCheck();

    await expect(isTableReachable('bookings')).resolves.toBe(true);
    expect(fromMock).toHaveBeenCalledWith('bookings');
    expect(selectMock).toHaveBeenCalledWith('id');
    expect(limitMock).toHaveBeenCalledWith(1);
  });

  it('returns false when the read returns a Postgres error', async () => {
    limitMock.mockResolvedValue({ data: null, error: { message: 'connection refused' } });
    const { isTableReachable } = await importHealthCheck();

    await expect(isTableReachable('organizations')).resolves.toBe(false);
  });

  it('returns false without throwing when the client itself throws', async () => {
    limitMock.mockRejectedValue(new Error('network down'));
    const { isTableReachable } = await importHealthCheck();

    await expect(isTableReachable('users')).resolves.toBe(false);
  });
});
