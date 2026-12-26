import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
let ownRow: {
  id: string;
  role: string[];
  organization_id: string;
  login_app_id: string | null;
  status: string;
} | null = null;
const createBearerUserClientMock = vi.fn((_token: string) => ({ bearer: true }));

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/bearer', () => ({
  createBearerUserClient: (token: string) => createBearerUserClientMock(token),
}));

// Users lookups answer the caller row; anything past authorization finds no
// active subscription, which proves the caller got through the auth checks.
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      contains: () => chain,
      order: () => chain,
      limit: async () => ({ data: [], error: null }),
      // The caller's rows and the organizer count both await the chain itself.
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: ownRow ? [ownRow] : [], count: 0, error: null }),
    };
    return {
      auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
      from: () => chain,
    };
  },
}));

const { checkCanAddOrganizer, ForbiddenError, NoSubscriptionError, UnauthorizedError } =
  await import('@/lib/services/organization/organizer-manage-service');

function checkFor(requestedOrganizationId: string | null) {
  return checkCanAddOrganizer({ accessToken: 'token-1', requestedOrganizationId });
}

beforeEach(() => {
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  ownRow = null;
  createBearerUserClientMock.mockClear();
});

describe('checkCanAddOrganizer authorization', () => {
  it('lets an organizer of the requested org through', async () => {
    ownRow = {
      id: 'u-1',
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
      organization_id: 'org-a',
    };

    await expect(checkFor('org-a')).rejects.toBeInstanceOf(NoSubscriptionError);
  });

  it('lets an admin through for the org it acts for, using the caller token', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };

    await expect(checkFor(null)).rejects.toBeInstanceOf(NoSubscriptionError);
    expect(createBearerUserClientMock).toHaveBeenCalledWith('token-1');
  });

  it('forbids an admin asking for another org', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };

    await expect(checkFor('org-b')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('refuses an admin without a grant like an unknown user', async () => {
    actingContext = { kind: 'admin-no-grant' };

    await expect(checkFor('org-a')).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
