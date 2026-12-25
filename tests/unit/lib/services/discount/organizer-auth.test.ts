import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActingContext } from '@/lib/auth/acting-context';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

let orgRow: {
  organization_id: string;
  role: string[];
  login_app_id: string | null;
  status: string;
} | null = null;
let accountAllowed = true;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', () => ({
  resolveActingContext: async () => actingContext,
}));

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
  actingContext = { kind: 'organizer', roles: ['organizer'] };
});

describe('getAuthenticatedOrganizer', () => {
  it('returns the organizer of the requested org', async () => {
    orgRow = { organization_id: ORG_A, role: ['organizer'], login_app_id: null, status: 'active' };

    expect(await getAuthenticatedOrganizer(ORG_A)).toEqual({
      organizationId: ORG_A,
      role: ['organizer'],
    });
  });

  it('returns null for an admin + organizer row on the organizer path', async () => {
    orgRow = {
      organization_id: ORG_A,
      role: ['admin', 'organizer'],
      login_app_id: null,
      status: 'active',
    };

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });

  it('returns null when the account holds admin on another org row', async () => {
    orgRow = { organization_id: ORG_A, role: ['organizer'], login_app_id: null, status: 'active' };
    accountAllowed = false;

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });

  it('returns null for a pilgrim row', async () => {
    orgRow = { organization_id: ORG_A, role: ['pilgrim'], login_app_id: null, status: 'active' };

    expect(await getAuthenticatedOrganizer(ORG_A)).toBeNull();
  });
});

describe('getAuthenticatedOrganizer for an admin acting through an org grant (card #281)', () => {
  it('returns the organizer of the granted org', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_A, adminUserId: 'admin-1' };

    expect(await getAuthenticatedOrganizer(ORG_A)).toEqual({
      organizationId: ORG_A,
      role: ['organizer'],
    });
  });

  it('returns null for another org', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_A, adminUserId: 'admin-1' };

    expect(await getAuthenticatedOrganizer(ORG_B)).toBeNull();
  });

  it('returns null without a grant, whatever row the account holds', async () => {
    actingContext = { kind: 'admin-no-grant' };
    orgRow = { organization_id: ORG_A, role: ['organizer'], login_app_id: null, status: 'active' };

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
