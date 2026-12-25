import { beforeEach, describe, expect, it, vi } from 'vitest';

let roleRows: { role: string[] | null; login_app_id: string | null }[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: async () => ({ data: roleRows, error: null }),
      }),
    }),
  }),
}));

const { isAccountAllowedOnPlatform } = await import('@/lib/auth/platform-access-server');

beforeEach(() => {
  roleRows = [];
});

describe('isAccountAllowedOnPlatform', () => {
  it('allows a multi-org organizer', async () => {
    roleRows = [
      { role: ['organizer'], login_app_id: null },
      { role: ['organizer', 'guide'], login_app_id: null },
    ];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  // Card #281: admins are allowed; the org grant is checked by the guards.
  it('allows an account holding admin on any organization row', async () => {
    roleRows = [
      { role: ['organizer'], login_app_id: null },
      { role: ['admin'], login_app_id: null },
    ];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  it('allows an admin + organizer row', async () => {
    roleRows = [{ role: ['admin', 'organizer'], login_app_id: null }];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  it('tolerates a null role column', async () => {
    roleRows = [
      { role: null, login_app_id: null },
      { role: ['organizer'], login_app_id: null },
    ];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });
});
