import { describe, expect, it } from 'vitest';

import {
  countRegistrationTravellers,
  fetchOrganizerTrip,
  fetchPilgrimLogins,
  fetchTripTraveller,
} from '@/lib/repositories/hajj-traveller-repository';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #773: what the removal dialog needs to know, read with the organiser's own client.

const TRAVELLERS = 3;

function clientAnswering(result: object) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ['from', 'select', 'eq', 'in', 'maybeSingle']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  return { client: builder as unknown as SupabaseClient, calls };
}

describe('hajj traveller reads', () => {
  it('reads a trip of the organisation only', async () => {
    const { client, calls } = clientAnswering({ data: { status: 'planned' }, error: null });

    await expect(
      fetchOrganizerTrip(client, { tripId: 't-1', organizationId: 'org-1' }),
    ).resolves.toEqual({ status: 'planned' });
    expect(calls).toContainEqual(['eq', 'organization_id', 'org-1']);
  });

  it('reads the registration behind a traveller', async () => {
    const { client, calls } = clientAnswering({ data: null, error: null });

    await expect(
      fetchTripTraveller(client, { tripId: 't-1', pilgrimId: 'p-1' }),
    ).resolves.toBeNull();
    expect(calls).toContainEqual(['from', 'trip_pilgrims']);
    expect(calls).toContainEqual(['eq', 'pilgrim_id', 'p-1']);
  });

  it('counts the travellers of one registration on the trip', async () => {
    const { client, calls } = clientAnswering({ count: TRAVELLERS, error: null });

    await expect(
      countRegistrationTravellers(client, { tripId: 't-1', registrationId: 'r-1' }),
    ).resolves.toBe(TRAVELLERS);
    expect(calls).toContainEqual(['eq', 'trip_id', 't-1']);
    expect(calls).toContainEqual(['eq', 'hajj_registration_id', 'r-1']);
  });

  it('reads the logins of pilgrims of the organisation', async () => {
    const { client, calls } = clientAnswering({ data: [{ id: 'p-1' }], error: null });

    await expect(
      fetchPilgrimLogins(client, { pilgrimIds: ['p-1'], organizationId: 'org-1' }),
    ).resolves.toEqual([{ id: 'p-1' }]);
    expect(calls).toContainEqual(['from', 'pilgrims']);
    expect(calls).toContainEqual(['eq', 'organization_id', 'org-1']);
    expect(calls).toContainEqual(['in', 'id', ['p-1']]);
  });

  it('throws when a read fails', async () => {
    const { client } = clientAnswering({ data: null, error: { message: 'down' } });

    await expect(fetchTripTraveller(client, { tripId: 't', pilgrimId: 'p' })).rejects.toThrow(
      'down',
    );
  });
});
