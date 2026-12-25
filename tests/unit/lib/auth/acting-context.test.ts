import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

type AccountRow = {
  id: string;
  role: string[] | null;
  organization_id: string | null;
  login_app_id: string | null;
};

let accountRows: AccountRow[] = [];
let lookupError: { code: string } | null = null;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: async () => ({ data: lookupError ? null : accountRows, error: lookupError }),
      }),
    }),
  }),
}));

const { actingUserFor, resolveActingContext } = await import('@/lib/auth/acting-context');

const ORG_A = '00000000-0000-0000-0000-00000000000a';

function userClientReturning(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

beforeEach(() => {
  accountRows = [];
  lookupError = null;
});

describe('resolveActingContext', () => {
  it('resolves a normal account as organizer without calling the grant RPC', async () => {
    accountRows = [{ id: 'u-1', role: ['organizer'], login_app_id: null, organization_id: ORG_A }];
    const { client, rpc } = userClientReturning({ data: null, error: null });

    expect(await resolveActingContext(client, 'auth-1')).toEqual({
      kind: 'organizer',
      roles: ['organizer'],
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('throws when the account rows cannot be read', async () => {
    lookupError = { code: '57014' };
    const { client } = userClientReturning({ data: null, error: null });

    await expect(resolveActingContext(client, 'auth-1')).rejects.toThrow('acting context');
  });

  it('resolves an admin with a grant as admin-as-org', async () => {
    accountRows = [{ id: 'admin-1', role: ['admin'], login_app_id: null, organization_id: null }];
    const { client, rpc } = userClientReturning({ data: ORG_A, error: null });

    expect(await resolveActingContext(client, 'auth-1')).toEqual({
      kind: 'admin-as-org',
      organizationId: ORG_A,
      adminUserId: 'admin-1',
    });
    expect(rpc).toHaveBeenCalledWith('current_acting_org_id');
  });

  it('resolves an admin without a grant as admin-no-grant', async () => {
    accountRows = [{ id: 'admin-1', role: ['admin'], login_app_id: null, organization_id: null }];
    const { client } = userClientReturning({ data: null, error: null });

    expect(await resolveActingContext(client, 'auth-1')).toEqual({ kind: 'admin-no-grant' });
  });

  it('never grants when the RPC errors', async () => {
    accountRows = [{ id: 'admin-1', role: ['admin'], login_app_id: null, organization_id: null }];
    const { client } = userClientReturning({ data: ORG_A, error: { code: '500' } });

    expect(await resolveActingContext(client, 'auth-1')).toEqual({ kind: 'admin-no-grant' });
  });

  it('treats an admin without a user session client as admin-no-grant', async () => {
    accountRows = [{ id: 'admin-1', role: ['admin'], login_app_id: null, organization_id: null }];

    expect(await resolveActingContext(null, 'auth-1')).toEqual({ kind: 'admin-no-grant' });
  });

  it('prefers the org-less row as the admin user id for a dual-role account', async () => {
    accountRows = [
      { id: 'org-row', role: ['admin', 'organizer'], login_app_id: null, organization_id: ORG_A },
      { id: 'admin-row', role: ['admin'], login_app_id: null, organization_id: null },
    ];
    const { client } = userClientReturning({ data: ORG_A, error: null });

    expect(await resolveActingContext(client, 'auth-1')).toMatchObject({
      kind: 'admin-as-org',
      adminUserId: 'admin-row',
    });
  });

  it('falls back to the first row when a dual-role account has no org-less row', async () => {
    accountRows = [
      { id: 'org-row', role: ['admin', 'organizer'], login_app_id: null, organization_id: ORG_A },
    ];
    const { client } = userClientReturning({ data: ORG_A, error: null });

    expect(await resolveActingContext(client, 'auth-1')).toMatchObject({
      kind: 'admin-as-org',
      adminUserId: 'org-row',
    });
  });
});

describe('actingUserFor', () => {
  it('builds an organizer of the granted org with the admin user id', () => {
    const ctx = { kind: 'admin-as-org' as const, organizationId: ORG_A, adminUserId: 'admin-1' };

    expect(actingUserFor(ctx)).toEqual({
      id: 'admin-1',
      role: ['organizer'],
      organization_id: ORG_A,
      actorId: null,
    });
  });
});
