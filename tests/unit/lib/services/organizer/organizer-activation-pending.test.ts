import { beforeEach, describe, expect, it, vi } from 'vitest';

let userRows: Array<{ id: string; auth_user_id: string | null }> = [];
let lastSignIn: Record<string, string | null> = {};

vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ contains: async () => ({ data: userRows, error: null }) }),
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: { user: { id, last_sign_in_at: lastSignIn[id] ?? null } },
          error: null,
        }),
      },
    },
  }),
}));

beforeEach(() => {
  userRows = [
    { id: 'user-signed-in', auth_user_id: 'auth-1' },
    { id: 'user-never', auth_user_id: 'auth-2' },
    { id: 'user-no-auth', auth_user_id: null },
  ];
  lastSignIn = { 'auth-1': '2026-10-01T10:00:00Z', 'auth-2': null };
});

describe('findOrganizersAwaitingActivation', () => {
  it('returns only organizers whose auth user never signed in', async () => {
    const { findOrganizersAwaitingActivation } =
      await import('@/lib/services/auth/organizer-activation-service');

    expect(await findOrganizersAwaitingActivation('org-1')).toEqual(['user-never']);
  });
});
