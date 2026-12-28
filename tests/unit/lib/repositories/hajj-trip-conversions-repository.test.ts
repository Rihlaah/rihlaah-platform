import { beforeEach, describe, expect, it, vi } from 'vitest';

import { countConvertedHajjRegistrations } from '@/lib/repositories/hajj-trip-conversions-repository';

// Card #773: how many hajj registrations were placed on a trip, read with the organiser's session.

const mocks = vi.hoisted(() => ({
  calls: [] as unknown[][],
  result: { count: 0 as number | null, error: null as { message: string } | null },
}));

vi.mock('@/lib/supabase/client', () => {
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(mocks.result).then(resolve),
  };
  for (const method of ['from', 'select', 'eq']) {
    builder[method] = (...args: unknown[]) => {
      mocks.calls.push([method, ...args]);
      return builder;
    };
  }
  return { supabase: builder };
});

beforeEach(() => {
  mocks.calls.length = 0;
  mocks.result = { count: 2, error: null };
});

describe('countConvertedHajjRegistrations', () => {
  it('counts the converted registrations of the trip', async () => {
    await expect(countConvertedHajjRegistrations('t-1')).resolves.toBe(2);
    expect(mocks.calls).toContainEqual(['from', 'hajj_registrations']);
    expect(mocks.calls).toContainEqual(['eq', 'trip_id', 't-1']);
    expect(mocks.calls).toContainEqual(['eq', 'status', 'converted']);
  });

  it('throws when the read fails', async () => {
    mocks.result = { count: null, error: { message: 'down' } };

    await expect(countConvertedHajjRegistrations('t-1')).rejects.toThrow('down');
  });
});
