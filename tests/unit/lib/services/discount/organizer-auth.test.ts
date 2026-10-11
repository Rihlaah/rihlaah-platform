import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

let orgRow: { organization_id: string; role: string[] } | null = null;
let accountAllowed = true;

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: orgRow, error: null }),
    };
    return { from: () => chain };
  },
}));

vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: async () => accountAllowed,
}));

const { canAccessOrganization, getAuthenticatedOrganizer } =
  await import('@/lib/services/discount/organizer-auth');

beforeEach(() => {
  orgRow = null;
  accountAllowed = true;
});

describe('getAuthenticatedOrganizer', () => {
  it('returns the organizer of the requested org', async () => {
    orgRow = { organization_id: ORG_A, role: ['organizer'] };

    expect(await getAuthenticatedOrganizer(ORG_A)).toEqual({
      organizationId: ORG_A,
      role: ['organizer'],
    });
  });

  it('returns null for an admin + organizer row (card #279)', async () => {
    orgRow = { organization_id: ORG_A, role: ['admin', 'organizer'] };

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });

  it('returns null when the account holds admin on another org row', async () => {
    orgRow = { organization_id: ORG_A, role: ['organizer'] };
    accountAllowed = false;

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });

  it('returns null for a pilgrim row', async () => {
    orgRow = { organization_id: ORG_A, role: ['pilgrim'] };

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });
});

describe('canAccessOrganization', () => {
  it('allows the organizer own org', () => {
    expect(canAccessOrganization({ organizationId: ORG_A, role: ['organizer'] }, ORG_A)).toBe(true);
  });

  it('no longer lets admin into another org (card #279)', () => {
    expect(canAccessOrganization({ organizationId: ORG_A, role: ['admin'] }, ORG_B)).toBe(false);
  });
});
