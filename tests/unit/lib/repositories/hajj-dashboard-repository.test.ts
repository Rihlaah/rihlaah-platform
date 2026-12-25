import { describe, expect, it, vi } from 'vitest';

import {
  fetchHajjRegistrationRow,
  fetchHajjSeasonRows,
  fetchOrganizationHajjEnabled,
  fetchOrganizationHasHajjTrips,
  listHajjRegistrationRows,
} from '@/lib/repositories/hajj-dashboard-repository';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: the dashboard reads run as the signed-in user (RLS decides) and always name the
// organisation they show.

interface FakeResult {
  data: unknown;
  error: { message: string } | null;
}

function fakeClient(result: FakeResult) {
  const calls: { method: string; args: unknown[] }[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'limit']) {
    builder[method] = vi.fn((...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    });
  }
  builder.maybeSingle = vi.fn(async () => result);
  builder.then = (resolve: (value: FakeResult) => unknown) => resolve(result);
  const from = vi.fn((table: string) => {
    calls.push({ method: 'from', args: [table] });
    return builder;
  });
  const rpc = vi.fn(async (name: string, params: unknown) => {
    calls.push({ method: 'rpc', args: [name, params] });
    return result;
  });
  return { client: { from, rpc } as unknown as SupabaseClient, calls };
}

const OK = (data: unknown): FakeResult => ({ data, error: null });
const FAILED: FakeResult = { data: null, error: { message: 'boom' } };

describe('fetchOrganizationHajjEnabled', () => {
  it('reads the flag of the named organisation', async () => {
    const { client, calls } = fakeClient(OK({ hajj_enabled: true }));

    await expect(fetchOrganizationHajjEnabled(client, 'org-1')).resolves.toBe(true);
    expect(calls).toContainEqual({ method: 'from', args: ['organizations'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['id', 'org-1'] });
  });

  it('is false when the organisation is not visible or the module is off', async () => {
    expect(await fetchOrganizationHajjEnabled(fakeClient(OK(null)).client, 'org-1')).toBe(false);
    expect(
      await fetchOrganizationHajjEnabled(fakeClient(OK({ hajj_enabled: false })).client, 'org-1'),
    ).toBe(false);
  });

  it('throws on a database error', async () => {
    await expect(
      fetchOrganizationHajjEnabled(fakeClient(FAILED).client, 'org-1'),
    ).rejects.toThrow();
  });
});

describe('fetchOrganizationHasHajjTrips', () => {
  it('looks for one Hajj trip of the named organisation', async () => {
    const { client, calls } = fakeClient(OK([{ id: 'trip-1' }]));

    await expect(fetchOrganizationHasHajjTrips(client, 'org-1')).resolves.toBe(true);
    expect(calls).toContainEqual({ method: 'from', args: ['trips'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['organization_id', 'org-1'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['type', 'hajj'] });
    expect(calls).toContainEqual({ method: 'limit', args: [1] });
  });

  it('is false without one', async () => {
    await expect(fetchOrganizationHasHajjTrips(fakeClient(OK([])).client, 'org-1')).resolves.toBe(
      false,
    );
  });

  it('throws on a database error', async () => {
    await expect(
      fetchOrganizationHasHajjTrips(fakeClient(FAILED).client, 'org-1'),
    ).rejects.toThrow();
  });
});

describe('fetchHajjSeasonRows', () => {
  it('filters on the organisation and orders by the latest start date', async () => {
    const rows = [{ id: 'season-1' }];
    const { client, calls } = fakeClient(OK(rows));

    await expect(fetchHajjSeasonRows(client, 'org-1')).resolves.toEqual(rows);
    expect(calls).toContainEqual({ method: 'from', args: ['hajj_seasons'] });
    expect(calls).toContainEqual({ method: 'eq', args: ['organization_id', 'org-1'] });
    expect(calls).toContainEqual({
      method: 'order',
      args: ['expected_start_date', { ascending: false }],
    });
  });

  it('throws on a database error', async () => {
    await expect(fetchHajjSeasonRows(fakeClient(FAILED).client, 'org-1')).rejects.toThrow();
  });
});

describe('listHajjRegistrationRows', () => {
  it('calls the list function with the paging and search parameters', async () => {
    const { client, calls } = fakeClient(OK([]));

    await listHajjRegistrationRows(client, {
      seasonId: 'season-1',
      search: 'aisha',
      limit: 50,
      offset: 100,
    });

    expect(calls).toContainEqual({
      method: 'rpc',
      args: [
        'rpc_list_hajj_registrations',
        { p_season_id: 'season-1', p_search: 'aisha', p_limit: 50, p_offset: 100, p_status: null },
      ],
    });
  });

  it('passes one status to the list function', async () => {
    const { client, calls } = fakeClient(OK([]));

    await listHajjRegistrationRows(client, {
      seasonId: 'season-1',
      search: '',
      limit: 50,
      offset: 0,
      status: 'cancelled',
    });

    const rpcCall = calls.find((call) => call.method === 'rpc');
    expect((rpcCall?.args[1] as { p_status: unknown }).p_status).toBe('cancelled');
  });

  it('sends no filter for a blank search', async () => {
    const { client, calls } = fakeClient(OK([]));

    await listHajjRegistrationRows(client, {
      seasonId: 'season-1',
      search: '   ',
      limit: 50,
      offset: 0,
    });

    const rpcCall = calls.find((call) => call.method === 'rpc');
    expect((rpcCall?.args[1] as { p_search: unknown }).p_search).toBeNull();
  });

  it('treats a null result as no rows and throws on an error', async () => {
    const params = { seasonId: 's', search: '', limit: 50, offset: 0 };

    await expect(listHajjRegistrationRows(fakeClient(OK(null)).client, params)).resolves.toEqual(
      [],
    );
    await expect(listHajjRegistrationRows(fakeClient(FAILED).client, params)).rejects.toThrow();
  });
});

describe('fetchHajjRegistrationRow', () => {
  it('reads one registration by id and returns null when it is not visible', async () => {
    const found = fakeClient(OK({ id: 'reg-1' }));

    await expect(fetchHajjRegistrationRow(found.client, 'reg-1')).resolves.toEqual({ id: 'reg-1' });
    expect(found.calls).toContainEqual({ method: 'eq', args: ['id', 'reg-1'] });
    await expect(
      fetchHajjRegistrationRow(fakeClient(OK(null)).client, 'reg-1'),
    ).resolves.toBeNull();
  });

  it('throws on a database error', async () => {
    await expect(fetchHajjRegistrationRow(fakeClient(FAILED).client, 'reg-1')).rejects.toThrow();
  });

  it("reads the season's two document requirements, never the draft id", async () => {
    const { client, calls } = fakeClient(OK(null));

    await fetchHajjRegistrationRow(client, 'reg-1');

    const columns = String(calls.find((call) => call.method === 'select')?.args[0]);
    expect(columns).toMatch(
      /hajj_seasons\([^)]*passport_copy_requirement, photo_requirement(, content)?\)/,
    );
    expect(columns).not.toContain('draft_id');
    expect(columns).not.toContain('token');
  });

  it('reads what the detail page edits', async () => {
    const { client, calls } = fakeClient(OK(null));

    await fetchHajjRegistrationRow(client, 'reg-1');

    const columns = String(calls.find((call) => call.method === 'select')?.args[0]);
    for (const column of [
      'max_persons',
      'package_id',
      'nusuk_reference',
      'room_type',
      'person_type',
    ]) {
      expect(columns).toContain(column);
    }
  });
});
