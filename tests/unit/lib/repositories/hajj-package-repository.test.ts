import { describe, expect, it } from 'vitest';

import {
  deletePackageRow,
  findPackageRow,
  insertPackageRow,
  listHajjTripRows,
  listPackageRows,
  updatePackageRow,
} from '@/lib/repositories/hajj-package-repository';
import { HajjPackageRepositoryError } from '@/lib/services/hajj-packages/hajj-package-errors';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #765: every statement on packages names the organisation and the season, next to RLS.

type Call = [string, ...unknown[]];

/** A Supabase query builder that records its calls and answers with `result`. */
function recordingClient(result: { data?: unknown; error?: unknown }) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) =>
      resolve({ data: result.data ?? null, error: result.error ?? null }),
  };
  for (const method of ['from', 'select', 'insert', 'update', 'delete', 'eq', 'order']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  for (const method of ['single', 'maybeSingle']) {
    builder[method] = () => builder;
  }
  return { client: builder as unknown as SupabaseClient, calls };
}

const SCOPE = { organizationId: 'org-1', seasonId: 'season-1' };
const TARGET = { ...SCOPE, packageId: 'package-1' };
const SCOPE_FILTERS: Call[] = [
  ['eq', 'organization_id', 'org-1'],
  ['eq', 'season_id', 'season-1'],
];
const PAYLOAD = {
  name: 'Comfort',
  nusuk_package_name: null,
  category: null,
  room_types: ['2-persoons' as const],
  trip_id: null,
  sort_order: 0,
};

function filtersOf(calls: Call[]): Call[] {
  return calls.filter(([method]) => method === 'eq');
}

describe('hajj package repository', () => {
  it('lists the packages of one season by order and name, with count and trip', async () => {
    const { client, calls } = recordingClient({ data: [] });

    await listPackageRows(client, SCOPE);

    expect(calls[0]).toEqual(['from', 'hajj_packages']);
    expect(calls[1][1]).toContain('hajj_registrations(count)');
    expect(calls[1][1]).toContain('trips(id, trip_name, start_date, end_date)');
    expect(filtersOf(calls)).toEqual(SCOPE_FILTERS);
    expect(calls.filter(([method]) => method === 'order')).toEqual([
      ['order', 'sort_order', { ascending: true }],
      ['order', 'name', { ascending: true }],
    ]);
  });

  it('reads, changes and deletes one package only inside its organisation and season', async () => {
    const found = recordingClient({ data: { id: 'package-1' } });
    await findPackageRow(found.client, TARGET);
    const changed = recordingClient({ data: { id: 'package-1' } });
    await updatePackageRow(changed.client, TARGET, { is_active: false });
    const removed = recordingClient({ data: { id: 'package-1' } });

    await expect(deletePackageRow(removed.client, TARGET)).resolves.toBe(true);

    for (const { calls } of [found, changed, removed]) {
      expect(filtersOf(calls)).toEqual([...SCOPE_FILTERS, ['eq', 'id', 'package-1']]);
    }
    expect(changed.calls).toContainEqual(['update', { is_active: false }]);
  });

  it('says when nothing was deleted', async () => {
    const { client } = recordingClient({});

    await expect(deletePackageRow(client, TARGET)).resolves.toBe(false);
  });

  it('inserts with the organisation and season of the scope', async () => {
    const { client, calls } = recordingClient({ data: { id: 'package-1' } });

    await insertPackageRow(client, SCOPE, PAYLOAD);

    expect(calls).toContainEqual([
      'insert',
      { ...PAYLOAD, organization_id: 'org-1', season_id: 'season-1' },
    ]);
  });

  it('reads only the Hajj trips of the organisation', async () => {
    const { client, calls } = recordingClient({ data: [] });

    await listHajjTripRows(client, 'org-1');

    expect(calls[0]).toEqual(['from', 'trips']);
    expect(filtersOf(calls)).toEqual([
      ['eq', 'organization_id', 'org-1'],
      ['eq', 'type', 'hajj'],
    ]);
  });

  it('keeps the SQLSTATE of a database error', async () => {
    const { client } = recordingClient({ error: { code: '23503', message: 'in use' } });

    await expect(deletePackageRow(client, TARGET)).rejects.toEqual(
      new HajjPackageRepositoryError('23503', 'in use'),
    );
  });
});
