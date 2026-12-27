import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #764: the pilgrim page also reads the Hajj registration a pilgrim came from. Each table
// answers from a queue; the filters are kept so a test can read them.

const mocks = vi.hoisted(() => ({
  answers: {} as Record<string, { data: unknown; error: { message: string } | null }[]>,
  filters: [] as unknown[][],
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from(table: string) {
      const query: Record<string, unknown> = {
        then: (resolve: (value: unknown) => void) =>
          resolve(mocks.answers[table]?.shift() ?? { data: [], error: null }),
      };
      for (const method of ['select', 'eq', 'neq', 'in', 'not']) {
        query[method] = (...args: unknown[]) => {
          mocks.filters.push([table, method, ...args]);
          return query;
        };
      }
      return query;
    },
  },
}));

const { fetchHajjFellowTravellers, fetchHajjRegistrationsOfPilgrim } =
  await import('@/lib/repositories/hajj-pilgrim-repository');

const ok = (data: unknown) => ({ data, error: null });

function place(id: string, createdAt: string) {
  return {
    hajj_registration_id: id,
    trip: { id: `trip-${id}`, trip_name: `Hadj ${id}` },
    registration: { id, registration_number: `HAJJ-${id}`, created_at: createdAt },
  };
}

beforeEach(() => {
  mocks.answers = {};
  mocks.filters = [];
});

describe('fetchHajjRegistrationsOfPilgrim', () => {
  it('returns the registrations with their trip, newest first', async () => {
    mocks.answers.trip_pilgrims = [ok([place('r1', '2026-01-01'), place('r2', '2027-01-01')])];

    expect(await fetchHajjRegistrationsOfPilgrim('ibrahim')).toEqual([
      {
        id: 'r2',
        registrationNumber: 'HAJJ-r2',
        createdAt: '2027-01-01',
        trip: { id: 'trip-r2', name: 'Hadj r2' },
      },
      expect.objectContaining({ id: 'r1' }),
    ]);
    expect(mocks.filters).toContainEqual(['trip_pilgrims', 'eq', 'pilgrim_id', 'ibrahim']);
  });

  it('leaves out a registration the caller may not read', async () => {
    mocks.answers.trip_pilgrims = [ok([{ ...place('r1', '2026-01-01'), registration: null }])];

    expect(await fetchHajjRegistrationsOfPilgrim('ibrahim')).toEqual([]);
  });

  it('fails when the places cannot be read', async () => {
    mocks.answers.trip_pilgrims = [{ data: null, error: { message: 'down' } }];

    await expect(fetchHajjRegistrationsOfPilgrim('ibrahim')).rejects.toThrow('down');
  });
});

describe('fetchHajjFellowTravellers', () => {
  const fellow = (id: string, firstName: string) => ({
    trip_id: 'trip-r1',
    pilgrim: { id, first_name: firstName, last_name: 'El Amrani' },
    trip: { trip_name: 'Hadj 2029' },
  });

  it('lists the others of the registration with their stored relation', async () => {
    mocks.answers.trip_pilgrims = [
      ok([place('r1', '2026-01-01')]),
      ok([fellow('fatima', 'Fatima'), fellow('yassin', 'Yassin')]),
    ];
    mocks.answers.pilgrim_relationships = [
      ok([
        {
          id: 'rel-1',
          related_pilgrim_id: 'fatima',
          trip_id: 'trip-r1',
          relationship_type: 'Partner',
        },
      ]),
    ];

    expect(await fetchHajjFellowTravellers('ibrahim')).toEqual([
      {
        id: 'fatima',
        first_name: 'Fatima',
        last_name: 'El Amrani',
        relatie: 'Partner',
        reis: 'Hadj 2029',
        trip_id: 'trip-r1',
        relationship_id: 'rel-1',
      },
      expect.objectContaining({ id: 'yassin', relatie: 'Medereiziger' }),
    ]);
    expect(mocks.filters).toContainEqual(['trip_pilgrims', 'neq', 'pilgrim_id', 'ibrahim']);
    expect(mocks.filters).toContainEqual(['trip_pilgrims', 'in', 'hajj_registration_id', ['r1']]);
  });

  it('asks for nobody when the pilgrim came from no registration', async () => {
    expect(await fetchHajjFellowTravellers('ibrahim')).toEqual([]);
    expect(mocks.filters.filter(([, method]) => method === 'in')).toEqual([]);
  });
});
