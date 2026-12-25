import { describe, expect, it, vi } from 'vitest';

import { ACTIVITY_REPORT_INTERVAL_MS, createActivityReporter } from '@/lib/auth/activity-report';

const NOW = Date.parse('2026-12-25T10:00:00Z');

function reporterWith(rpc: () => Promise<unknown>) {
  return createActivityReporter({ rpc } as never);
}

describe('createActivityReporter', () => {
  it('reports the first activity', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    await reporterWith(rpc)(NOW);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('record_user_activity');
  });

  it('reports at most once per interval', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const report = reporterWith(rpc);
    await report(NOW);
    await report(NOW + ACTIVITY_REPORT_INTERVAL_MS - 1);
    expect(rpc).toHaveBeenCalledTimes(1);
    await report(NOW + ACTIVITY_REPORT_INTERVAL_MS);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('swallows a failed report and tries again after the interval', async () => {
    const rpc = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const report = reporterWith(rpc);
    await expect(report(NOW)).resolves.toBeUndefined();
    await report(NOW + ACTIVITY_REPORT_INTERVAL_MS);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
