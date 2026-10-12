import { beforeEach, describe, expect, it, vi } from 'vitest';

let roleRows: { role: string[] | null }[] = [];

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
    roleRows = [{ role: ['organizer'] }, { role: ['organizer', 'guide'] }];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  // Card #281: admins are allowed; the org grant is checked by the guards.
  it('allows an account holding admin on any organization row', async () => {
    roleRows = [{ role: ['organizer'] }, { role: ['admin'] }];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  it('allows an admin + organizer row', async () => {
    roleRows = [{ role: ['admin', 'organizer'] }];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });

  it('tolerates a null role column', async () => {
    roleRows = [{ role: null }, { role: ['organizer'] }];

    expect(await isAccountAllowedOnPlatform('auth-1')).toBe(true);
  });
});
