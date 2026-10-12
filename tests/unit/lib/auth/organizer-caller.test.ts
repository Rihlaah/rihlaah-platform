import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
let ownRow: { id: string; role: string[] | null; organization_id: string | null } | null = null;
let cookieUser: { id: string } | null = null;

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      single: async () =>
        ownRow ? { data: ownRow, error: null } : { data: null, error: { code: 'PGRST116' } },
    };
    return { from: () => chain };
  },
}));

const cookieClient = { auth: { getUser: async () => ({ data: { user: cookieUser } }) } };
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => cookieClient,
}));

const { attributableActorId, createCookieUserClientFor, resolveOrganizerCaller } =
  await import('@/lib/auth/organizer-caller');

const GRANT: ActingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };

beforeEach(() => {
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  ownRow = null;
  cookieUser = null;
});

describe('resolveOrganizerCaller', () => {
  it('returns the own users row for a normal account', async () => {
    ownRow = { id: 'u-1', role: ['organizer'], organization_id: 'org-a' };

    expect(await resolveOrganizerCaller(null, 'auth-1')).toEqual({
      userId: 'u-1',
      organizationId: 'org-a',
      roles: ['organizer'],
      actorId: 'u-1',
    });
  });

  it('returns null when the account has no single users row', async () => {
    expect(await resolveOrganizerCaller(null, 'auth-1')).toBeNull();
  });

  it('returns the synthetic organizer for an admin with a grant', async () => {
    actingContext = GRANT;

    expect(await resolveOrganizerCaller(null, 'auth-1')).toEqual({
      userId: 'adm',
      organizationId: 'org-a',
      roles: ['organizer'],
      actorId: null,
    });
  });

  it('accepts the granted org as target', async () => {
    actingContext = GRANT;

    expect(await resolveOrganizerCaller(null, 'auth-1', 'org-a')).toMatchObject({
      organizationId: 'org-a',
    });
  });

  it('returns null for a target org other than the granted one', async () => {
    actingContext = GRANT;

    expect(await resolveOrganizerCaller(null, 'auth-1', 'org-b')).toBeNull();
  });

  it('returns null for an admin without a grant, even with an organizer row', async () => {
    actingContext = { kind: 'admin-no-grant' };
    ownRow = { id: 'u-1', role: ['admin', 'organizer'], organization_id: 'org-a' };

    expect(await resolveOrganizerCaller(null, 'auth-1')).toBeNull();
  });
});

describe('createCookieUserClientFor', () => {
  it('returns the cookie client when its user is the caller', async () => {
    cookieUser = { id: 'auth-1' };

    expect(await createCookieUserClientFor('auth-1')).toBe(cookieClient);
  });

  it.each([[null], [{ id: 'auth-2' }]])('returns null for cookie user %j', async (user) => {
    cookieUser = user;

    expect(await createCookieUserClientFor('auth-1')).toBeNull();
  });
});

describe('attributableActorId', () => {
  it('keeps the client actor for a normal organizer session', async () => {
    cookieUser = { id: 'auth-1' };

    expect(await attributableActorId('u-1')).toBe('u-1');
  });

  it.each([[GRANT], [{ kind: 'admin-no-grant' } as ActingContext]])(
    'stores no actor for an admin session (%j)',
    async (context) => {
      cookieUser = { id: 'auth-1' };
      actingContext = context;

      expect(await attributableActorId('admin-users-row')).toBeNull();
    },
  );
});
