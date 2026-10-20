import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORG = 'org-1';
const OTHER_ORG = 'org-2';

const state: { userOrgs: string[]; pilgrimOrgs: string[] } = { userOrgs: [], pilgrimOrgs: [] };

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({
          data: (table === 'users' ? state.userOrgs : state.pilgrimOrgs).map((id) => ({
            organization_id: id,
          })),
          error: null,
        }),
      }),
    }),
  }),
}));

beforeEach(() => {
  state.userOrgs = [];
  state.pilgrimOrgs = [];
});

describe('isAuthUserOutsideOrganization', () => {
  it('is false for an account without any organization rows', async () => {
    const { isAuthUserOutsideOrganization } =
      await import('@/lib/services/auth/auth-user-organization-service');

    expect(await isAuthUserOutsideOrganization('auth-1', ORG)).toBe(false);
  });

  it('is false for an account of the caller organization, also with dependents sharing it', async () => {
    state.userOrgs = [ORG];
    state.pilgrimOrgs = [ORG, ORG];
    const { isAuthUserOutsideOrganization } =
      await import('@/lib/services/auth/auth-user-organization-service');

    expect(await isAuthUserOutsideOrganization('auth-1', ORG)).toBe(false);
  });

  it('is true for an account that only belongs to another organization', async () => {
    state.userOrgs = [OTHER_ORG];
    const { isAuthUserOutsideOrganization } =
      await import('@/lib/services/auth/auth-user-organization-service');

    expect(await isAuthUserOutsideOrganization('auth-1', ORG)).toBe(true);
  });

  it('is true when only a pilgrim row of another organization exists', async () => {
    state.pilgrimOrgs = [OTHER_ORG];
    const { isAuthUserOutsideOrganization } =
      await import('@/lib/services/auth/auth-user-organization-service');

    expect(await isAuthUserOutsideOrganization('auth-1', ORG)).toBe(true);
  });
});
