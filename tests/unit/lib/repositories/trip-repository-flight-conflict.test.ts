import { beforeEach, describe, expect, it, vi } from 'vitest';

// Chaos UC-CHAOS-041: a flight save built on a stale copy is refused, a fresh one is stored.

const LOADED_AT = '2026-12-14T10:00:00.123456+00:00';
const SAVED_AT = '2026-12-14T10:00:05.000000+00:00';

const eqCalls: [string, unknown][] = [];
let updateResult: { data: unknown; error: unknown } = { data: null, error: null };

function makeChain(result: () => { data: unknown; error: unknown }) {
  const chain = {
    eq: (column: string, value: unknown) => {
      eqCalls.push([column, value]);
      return chain;
    },
    select: () => chain,
    single: () => Promise.resolve(result()),
    maybeSingle: () => Promise.resolve(result()),
  };
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () =>
        makeChain(() => ({
          data: { id: 'flight-1', trip_id: 'trip-1', status: 'planned', end_date: '2099-12-31' },
          error: null,
        })),
      update: () => makeChain(() => updateResult),
    }),
  },
}));

const { tripService } = await import('@/lib/repositories/trip-repository');
const { EditConflictError } = await import('@/lib/services/trip/trip-refusals');

beforeEach(() => {
  eqCalls.length = 0;
  updateResult = { data: { id: 'flight-1', updated_at: SAVED_AT }, error: null };
});

describe('tripService.updateFlight compare-and-set', () => {
  it('only updates the row that still has the loaded updated_at', async () => {
    await tripService.updateFlight('flight-1', { flight_number: 'KL812' }, LOADED_AT);

    expect(eqCalls).toContainEqual(['updated_at', LOADED_AT]);
  });

  it('refuses with the Dutch conflict notice when no row matches', async () => {
    updateResult = { data: null, error: null };

    const attempt = tripService.updateFlight('flight-1', { flight_number: 'KL813' }, LOADED_AT);

    await expect(attempt).rejects.toBeInstanceOf(EditConflictError);
    await expect(attempt).rejects.toThrow('intussen gewijzigd');
  });

  it('keeps the unconditional update when no loaded timestamp is given', async () => {
    await tripService.updateFlight('flight-1', { flight_number: 'KL812' });

    expect(eqCalls.some(([column]) => column === 'updated_at')).toBe(false);
  });
});
