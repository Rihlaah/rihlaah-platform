import { beforeEach, describe, expect, it, vi } from 'vitest';

let accountAllowed = true;

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: { id: 'db-1', organization_id: 'org-a' }, error: null }),
    };
    return { from: () => chain };
  },
}));

vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: async () => accountAllowed,
}));

const { authenticateOrganizer } = await import('@/lib/services/organizer/organizer-auth');
const { OrganizerForbiddenError } =
  await import('@/lib/services/organizer/organizer-service-errors');

beforeEach(() => {
  accountAllowed = true;
});

describe('authenticateOrganizer', () => {
  it('resolves the caller organization for an allowed account', async () => {
    await expect(authenticateOrganizer('Bearer token')).resolves.toEqual({
      userId: 'auth-1',
      dbUserId: 'db-1',
      organizationId: 'org-a',
    });
  });

  it('rejects an account the platform access policy denies (admin, card #279)', async () => {
    accountAllowed = false;

    await expect(authenticateOrganizer('Bearer token')).rejects.toBeInstanceOf(
      OrganizerForbiddenError,
    );
  });
});
