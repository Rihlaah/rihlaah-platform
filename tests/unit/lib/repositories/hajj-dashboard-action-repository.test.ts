import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #770: the read before an organiser action (as the signed-in user) and the service role calls
// that follow it.

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.rpc, from: mocks.from }),
}));

const {
  fetchHajjActionRegistration,
  markHajjRegistrationSeen,
  setHajjRegistrationStatus,
  updateHajjRegistration,
} = await import('@/lib/repositories/hajj-dashboard-action-repository');

function userClient(result: { data: unknown; error: { message: string } | null }) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['from', 'select', 'eq']) {
    builder[method] = vi.fn((...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    });
  }
  builder.maybeSingle = vi.fn(async () => result);
  return { client: builder as unknown as SupabaseClient, calls };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('fetchHajjActionRegistration', () => {
  it('filters on the id and on the organisation, and reads no path, token or draft', async () => {
    const { client, calls } = userClient({ data: { id: 'reg-1' }, error: null });

    await expect(
      fetchHajjActionRegistration(client, { registrationId: 'reg-1', organizationId: 'org-1' }),
    ).resolves.toEqual({ id: 'reg-1' });

    expect(calls).toContainEqual(['from', 'hajj_registrations']);
    expect(calls).toContainEqual(['eq', 'id', 'reg-1']);
    expect(calls).toContainEqual(['eq', 'organization_id', 'org-1']);
    const columns = String(calls.find(([method]) => method === 'select')?.[1]);
    expect(columns).not.toMatch(/_path|token|draft_id/);
    // Without it the stale-write check of the editor could not see a save by the customer.
    expect(columns).toMatch(/\bcustomer_updated_at\b/);
    // The package mail names the season with the month of the start date.
    expect(columns).toContain('season:hajj_seasons(slug, label, expected_start_date)');
    // Whether a failed package mail can have cost the customer an earlier link.
    expect(columns).toMatch(/\bpackage_check_requested_at\b/);
    expect(columns).toMatch(/\bdetails_requested_at\b/);
    expect(columns).toMatch(/\bpackage_reminder_count\b/);
    expect(columns).toMatch(/\bdetails_reminder_count\b/);
  });

  it('is null when the registration is not visible and throws on an error', async () => {
    const params = { registrationId: 'reg-1', organizationId: 'org-1' };

    await expect(
      fetchHajjActionRegistration(userClient({ data: null, error: null }).client, params),
    ).resolves.toBeNull();
    await expect(
      fetchHajjActionRegistration(
        userClient({ data: null, error: { message: 'boom' } }).client,
        params,
      ),
    ).rejects.toThrow('boom');
  });
});

describe('setHajjRegistrationStatus', () => {
  const params = {
    registrationId: 'reg-1',
    organizationId: 'org-1',
    action: 'cancel' as const,
    reason: 'Ziek',
  };

  it('calls the status function', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'reg-1', status: 'cancelled' }, error: null });

    await expect(setHajjRegistrationStatus(params)).resolves.toEqual({
      ok: true,
      data: { id: 'reg-1', status: 'cancelled' },
    });
    expect(mocks.rpc).toHaveBeenCalledWith('rpc_set_hajj_registration_status', {
      p_registration_id: 'reg-1',
      p_organization_id: 'org-1',
      p_action: 'cancel',
      p_reason: 'Ziek',
    });
  });

  it('answers a refusal of the database as its code', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'INVALID_STATUS_CHANGE' } });

    await expect(setHajjRegistrationStatus(params)).resolves.toEqual({
      ok: false,
      code: 'INVALID_STATUS_CHANGE',
      details: null,
    });
  });

  it('throws on any other error', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'connection lost' } });

    await expect(setHajjRegistrationStatus(params)).rejects.toThrow('connection lost');
  });
});

describe('markHajjRegistrationSeen', () => {
  it('stamps the moment on the registration of the organisation', async () => {
    const filters: unknown[][] = [];
    const builder = {
      update: vi.fn(() => builder),
      eq: vi.fn((...args: unknown[]) => {
        filters.push(args);
        return builder;
      }),
      then: (resolve: (value: { error: null }) => unknown) => resolve({ error: null }),
    };
    mocks.from.mockReturnValue(builder);

    await markHajjRegistrationSeen({ registrationId: 'reg-1', organizationId: 'org-1' });

    expect(mocks.from).toHaveBeenCalledWith('hajj_registrations');
    expect(builder.update).toHaveBeenCalledWith({ organizer_seen_at: expect.any(String) });
    expect(filters).toEqual([
      ['id', 'reg-1'],
      ['organization_id', 'org-1'],
    ]);
  });
});

describe('updateHajjRegistration', () => {
  it('calls the save function with the organisation and answers refusals as codes', async () => {
    const save = { registrationId: 'reg-1', organizationId: 'org-1', payload: { a: 1 } };
    mocks.rpc.mockResolvedValueOnce({ data: { state: 'open' }, error: null });

    await expect(updateHajjRegistration(save)).resolves.toMatchObject({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith('rpc_update_hajj_registration', {
      p_registration_id: 'reg-1',
      p_organization_id: 'org-1',
      p_payload: { a: 1 },
    });

    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'TOO_MANY_PERSONS' } });
    await expect(updateHajjRegistration(save)).resolves.toEqual({
      ok: false,
      code: 'TOO_MANY_PERSONS',
      details: null,
    });
  });
});
