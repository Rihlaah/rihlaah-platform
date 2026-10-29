import { afterEach, describe, expect, it, vi } from 'vitest';

const { fromMock, calls, result } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  calls: [] as Array<[string, unknown[]]>,
  result: { value: { data: null as unknown, error: null as unknown } },
}));

function chain(): Record<string, unknown> {
  const builder: Record<string, unknown> = {};
  for (const name of ['insert', 'update', 'eq', 'is', 'gt', 'select']) {
    builder[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return builder;
    };
  }
  builder.maybeSingle = async () => result.value;
  builder.then = (resolve: (value: unknown) => void) => resolve(result.value);
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const NOW = Date.parse('2026-10-16T10:00:00.000Z');

afterEach(() => {
  calls.length = 0;
  result.value = { data: null, error: null };
  vi.clearAllMocks();
});

describe('createOAuthState', () => {
  it('stores a random state for the org and user that expires in ten minutes', async () => {
    fromMock.mockImplementation(() => chain());
    const { createOAuthState } = await import('@/lib/services/mollie/mollie-oauth-state');

    const state = await createOAuthState(
      { organizationId: 'org-1', userId: 'auth-1', flow: 'oauth' },
      () => NOW,
    );

    expect(fromMock).toHaveBeenCalledWith('mollie_oauth_states');
    expect(state).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0]).toEqual([
      'insert',
      [
        {
          state,
          organization_id: 'org-1',
          created_by: 'auth-1',
          flow: 'oauth',
          expires_at: '2026-10-16T10:10:00.000Z',
        },
      ],
    ]);
  });

  it('gives a Client Link state a day, for the Mollie signup in between', async () => {
    fromMock.mockImplementation(() => chain());
    const { createOAuthState } = await import('@/lib/services/mollie/mollie-oauth-state');

    await createOAuthState(
      { organizationId: 'org-1', userId: 'auth-1', flow: 'client_link' },
      () => NOW,
    );

    expect(calls[0][1][0]).toMatchObject({
      flow: 'client_link',
      expires_at: '2026-10-17T10:00:00.000Z',
    });
  });

  it('throws when the insert fails', async () => {
    fromMock.mockImplementation(() => chain());
    result.value = { data: null, error: { message: 'boom' } };
    const { createOAuthState } = await import('@/lib/services/mollie/mollie-oauth-state');

    await expect(
      createOAuthState({ organizationId: 'org-1', userId: 'auth-1', flow: 'client_link' }),
    ).rejects.toThrow('mollie_oauth_states insert failed');
  });
});

describe('consumeOAuthState', () => {
  it('consumes only an unused, unexpired state in one update', async () => {
    fromMock.mockImplementation(() => chain());
    result.value = {
      data: { organization_id: 'org-1', created_by: 'auth-1', flow: 'oauth' },
      error: null,
    };
    const { consumeOAuthState } = await import('@/lib/services/mollie/mollie-oauth-state');

    const consumed = await consumeOAuthState('state-1', () => NOW);

    expect(consumed).toEqual({ organizationId: 'org-1', createdBy: 'auth-1', flow: 'oauth' });
    expect(calls).toEqual([
      ['update', [{ consumed_at: '2026-10-16T10:00:00.000Z' }]],
      ['eq', ['state', 'state-1']],
      ['is', ['consumed_at', null]],
      ['gt', ['expires_at', '2026-10-16T10:00:00.000Z']],
      ['select', ['organization_id, created_by, flow']],
    ]);
  });

  it('returns null for an unknown, used or expired state', async () => {
    fromMock.mockImplementation(() => chain());
    const { consumeOAuthState } = await import('@/lib/services/mollie/mollie-oauth-state');

    expect(await consumeOAuthState('state-x', () => NOW)).toBeNull();
  });
});
