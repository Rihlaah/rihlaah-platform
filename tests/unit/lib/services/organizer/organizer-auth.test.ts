import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActingContext } from '@/lib/auth/acting-context';

let accountAllowed = true;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

interface UserRow {
  id: string;
  organization_id: string | null;
  role: string[];
  status: string;
  login_app_id: string | null;
}

const ORGANIZER_ROW: UserRow = {
  id: 'db-1',
  organization_id: 'org-a',
  role: ['organizer'],
  status: 'active',
  login_app_id: null,
};
let userRows: UserRow[] = [ORGANIZER_ROW];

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
  getSupabaseAdmin: () => ({ from: () => ({ select: () => ({ eq: () => usersQuery() }) }) }),
}));

/** The login's rows, optionally narrowed to one company, as PostgREST answers. */
function usersQuery() {
  const answer = (rows: UserRow[]) => Promise.resolve({ data: rows, error: null });
  return Object.assign(answer(userRows), {
    eq: (_column: string, organizationId: string) =>
      answer(userRows.filter((row) => row.organization_id === organizationId)),
  });
}

vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: async () => accountAllowed,
}));

const { authenticateOrganizer } = await import('@/lib/services/organizer/organizer-auth');
const { OrganizerForbiddenError } =
  await import('@/lib/services/organizer/organizer-service-errors');

beforeEach(() => {
  accountAllowed = true;
  userRows = [ORGANIZER_ROW];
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

  describe('only an active organizer row counts (card #818)', () => {
    it.each([
      ['a marketer', { role: ['marketer'] }],
      ['a login of a company app', { login_app_id: 'demotravel' }],
      ['a guide', { role: ['guide'] }],
      ['a pilgrim', { role: ['pilgrim'] }],
      ['a blocked organizer', { status: 'inactive' }],
      ['an organizer without a company', { organization_id: null }],
    ])('refuses %s', async (_label, overrides) => {
      userRows = [{ ...ORGANIZER_ROW, ...overrides }];

      await expect(authenticateOrganizer('Bearer token')).rejects.toBeInstanceOf(
        OrganizerForbiddenError,
      );
    });

    it('never picks the marketer row of another company', async () => {
      userRows = [
        { ...ORGANIZER_ROW, id: 'db-2', organization_id: 'org-b', role: ['marketer'] },
        ORGANIZER_ROW,
      ];

      await expect(authenticateOrganizer('Bearer token')).resolves.toMatchObject({
        organizationId: 'org-a',
      });
      await expect(authenticateOrganizer('Bearer token', 'org-b')).rejects.toBeInstanceOf(
        OrganizerForbiddenError,
      );
    });
  });

  describe('an organizer of two companies on a payment route (card #818)', () => {
    const REFUSE = { refuseAmbiguousOrganization: true };

    beforeEach(() => {
      userRows = [ORGANIZER_ROW, { ...ORGANIZER_ROW, id: 'db-2', organization_id: 'org-b' }];
    });

    it('is refused without a requested company', async () => {
      await expect(authenticateOrganizer('Bearer token', null, REFUSE)).rejects.toBeInstanceOf(
        OrganizerForbiddenError,
      );
    });

    it('gets exactly the requested company', async () => {
      await expect(authenticateOrganizer('Bearer token', 'org-b', REFUSE)).resolves.toMatchObject({
        dbUserId: 'db-2',
        organizationId: 'org-b',
      });
    });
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
