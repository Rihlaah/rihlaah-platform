import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
interface OwnRow {
  id: string;
  role: string[] | null;
  organization_id: string | null;
  login_app_id: string | null;
  status: string;
}

let ownRows: OwnRow[] = [];
let cookieUser: { id: string } | null = null;

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const chain = {
      select: () => chain,
      eq: async () => ({ data: ownRows, error: null }),
    };
    return { from: () => chain };
  },
}));

const cookieClient = { auth: { getUser: async () => ({ data: { user: cookieUser } }) } };
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => cookieClient,
}));

const { createCookieUserClientFor, resolveOrganizerCaller } =
  await import('@/lib/auth/organizer-caller');

function organizerRow(organizationId: string, overrides: Partial<OwnRow> = {}): OwnRow {
  return {
    id: `row-${organizationId}`,
    role: ['organizer'],
    organization_id: organizationId,
    login_app_id: null,
    status: 'active',
    ...overrides,
  };
}

const GRANT: ActingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };

beforeEach(() => {
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  ownRows = [];
  cookieUser = null;
});

describe('resolveOrganizerCaller', () => {
  it('returns the own users row for a normal account', async () => {
    ownRows = [organizerRow('org-a', { id: 'u-1' })];

    expect(await resolveOrganizerCaller(null, 'auth-1')).toEqual({
      userId: 'u-1',
      organizationId: 'org-a',
      roles: ['organizer'],
      actorId: 'u-1',
    });
  });

  it('returns null when the account has no users row', async () => {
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

  it('answers the granted org for any other target, never the target', async () => {
    actingContext = GRANT;

    expect(await resolveOrganizerCaller(null, 'auth-1', 'org-b')).toMatchObject({
      organizationId: 'org-a',
    });
  });

  it('returns null for an admin without a grant, even with an organizer row', async () => {
    actingContext = { kind: 'admin-no-grant' };
    ownRows = [organizerRow('org-a', { role: ['admin', 'organizer'] })];

    expect(await resolveOrganizerCaller(null, 'auth-1')).toBeNull();
  });
});

// Card #818: one login can hold a row in several companies.
describe('resolveOrganizerCaller for a login with several rows', () => {
  const callerFor = (target?: string) => resolveOrganizerCaller(null, 'auth-1', target);

  it('picks the row of the company the request is about', async () => {
    ownRows = [organizerRow('org-a'), organizerRow('org-b')];

    expect(await callerFor('org-b')).toMatchObject({ organizationId: 'org-b' });
  });

  it('guesses no company when none is given', async () => {
    ownRows = [organizerRow('org-a'), organizerRow('org-b')];

    expect(await callerFor()).toBeNull();
  });

  it('never answers a company the login does not organize', async () => {
    ownRows = [organizerRow('org-a'), organizerRow('org-b', { role: ['marketer'] })];

    expect(await callerFor('org-b')).toMatchObject({ organizationId: 'org-a' });
    expect(await callerFor('org-c')).toMatchObject({ organizationId: 'org-a' });
  });

  it('finds the organizer row next to a pilgrim row', async () => {
    ownRows = [organizerRow('org-a', { role: ['pilgrim'] }), organizerRow('org-b')];

    expect(await callerFor()).toMatchObject({ organizationId: 'org-b' });
  });

  it.each(['inactive', 'pending'])('gives a row that is %s no rights', async (status) => {
    ownRows = [organizerRow('org-a', { status })];

    expect(await callerFor('org-a')).toBeNull();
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
