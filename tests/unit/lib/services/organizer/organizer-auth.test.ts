import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActingContext } from '@/lib/auth/acting-context';

let accountAllowed = true;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

const createClientMock = vi.fn((..._args: unknown[]) => ({
  auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClientMock(...args),
}));

const resolveActingContextMock = vi.fn(async (..._args: unknown[]) => actingContext);
vi.mock('@/lib/auth/acting-context', () => ({
  resolveActingContext: (...args: unknown[]) => resolveActingContextMock(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const row = {
      id: 'db-1',
      organization_id: 'org-a',
      role: ['organizer'],
      status: 'active',
      login_app_id: null,
    };
    const chain = {
      select: () => chain,
      eq: () => chain,
      then: (resolve: (answer: unknown) => unknown) => resolve({ data: [row], error: null }),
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
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  resolveActingContextMock.mockClear();
});

describe('authenticateOrganizer', () => {
  it('resolves the caller organization for an allowed account', async () => {
    await expect(authenticateOrganizer('Bearer token')).resolves.toEqual({
      userId: 'auth-1',
      dbUserId: 'db-1',
      organizationId: 'org-a',
      actorId: 'db-1',
    });
  });

  it('rejects an account the platform access policy denies', async () => {
    accountAllowed = false;

    await expect(authenticateOrganizer('Bearer token')).rejects.toBeInstanceOf(
      OrganizerForbiddenError,
    );
  });

  describe('admin acting through an org grant (card #281)', () => {
    const GRANT: ActingContext = {
      kind: 'admin-as-org',
      organizationId: 'org-granted',
      adminUserId: 'admin-db-1',
    };

    it('resolves the granted org with the admin users row as the db user', async () => {
      actingContext = GRANT;

      await expect(authenticateOrganizer('Bearer token')).resolves.toEqual({
        userId: 'auth-1',
        dbUserId: 'admin-db-1',
        organizationId: 'org-granted',
        actorId: null,
        actsViaAdminGrant: true,
      });
    });

    it('accepts the granted org when it is requested explicitly', async () => {
      actingContext = GRANT;

      await expect(authenticateOrganizer('Bearer token', 'org-granted')).resolves.toMatchObject({
        organizationId: 'org-granted',
      });
    });

    it('rejects a request for another org', async () => {
      actingContext = GRANT;

      await expect(authenticateOrganizer('Bearer token', 'org-a')).rejects.toBeInstanceOf(
        OrganizerForbiddenError,
      );
    });

    it('rejects an admin without a grant', async () => {
      actingContext = { kind: 'admin-no-grant' };

      await expect(authenticateOrganizer('Bearer token')).rejects.toBeInstanceOf(
        OrganizerForbiddenError,
      );
    });

    it('resolves the context with a client that carries the caller token', async () => {
      await authenticateOrganizer('Bearer token');

      expect(createClientMock.mock.calls.at(-1)?.[2]).toEqual({
        global: { headers: { Authorization: 'Bearer token' } },
      });
      expect(resolveActingContextMock).toHaveBeenCalledWith(expect.anything(), 'auth-1');
    });
  });
});
