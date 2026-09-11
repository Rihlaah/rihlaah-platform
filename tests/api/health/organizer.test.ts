import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const isTableReachableMock = vi.fn();

vi.mock('@/lib/monitoring/health-check', () => ({
  isTableReachable: isTableReachableMock,
}));

const { GET } = await import('@/app/api/health/organizer/route');

beforeEach(() => {
  isTableReachableMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/health/organizer', () => {
  it('returns 200 { status: ok } when the organizations table is reachable', async () => {
    isTableReachableMock.mockResolvedValue(true);

    const response = await GET();

    expect(isTableReachableMock).toHaveBeenCalledWith('organizations');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok' });
  });

  it('returns 503 when the organizations table is unreachable', async () => {
    isTableReachableMock.mockResolvedValue(false);

    const response = await GET();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ status: 'error' });
  });

  it('never caches the response', async () => {
    isTableReachableMock.mockResolvedValue(true);

    const response = await GET();

    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
});
