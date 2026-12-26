import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb } from './fake-account-db';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';
import type * as ProvisionAccountModule from '@/lib/auth/provision-account';
import type * as OrganizerManageModule from '@/lib/services/organization/organizer-manage-service';

// Card #587: POST /api/organisatoren replaces /api/auth/create-user + the
// browser insert for "add organizer". The real guard (assertOrgMembership)
// runs against an in-memory users table.

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222';
const CALLER_AUTH_ID = 'auth-caller';

let db: FakeDb;
let sessionUser: { id: string } | null = null;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
let ipCounter = 0;

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db.client }));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser }, error: null }) },
  }),
}));
vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));
vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: async () => true,
}));

const provisionAccountMock = vi.fn();
vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: (...args: unknown[]) => provisionAccountMock(...args),
}));

const limitMock = vi.fn();
vi.mock('@/lib/services/organization/organizer-manage-service', async (importOriginal) => ({
  ...(await importOriginal<typeof OrganizerManageModule>()),
  assertOrganizerLimitNotReached: (...args: unknown[]) => limitMock(...args),
}));

const activationMock = vi.fn();
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivationToUser: (...args: unknown[]) => activationMock(...args),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

function body(overrides: Record<string, unknown> = {}) {
  return {
    organization_id: ORG_ID,
    first_name: 'Nieuwe',
    last_name: 'Organisator',
    email: 'Nieuw@Example.com',
    mobile: '0612345678',
    status: 'active',
    ...overrides,
  };
}

function request(payload: unknown): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/organisatoren', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.1.${ipCounter}.1` },
    body: JSON.stringify(payload),
  });
}

async function post(payload: unknown = body()) {
  const { POST } = await import('@/app/api/organisatoren/route');
  const response = await POST(request(payload));
  return { status: response.status, json: await response.json() };
}

function account(created: boolean, neverSignedIn = created) {
  return { authUserId: created ? 'auth-new' : 'auth-existing', created, neverSignedIn };
}

beforeEach(() => {
  db = createFakeDb();
  db.tables.users = [
    {
      id: 'users-caller',
      auth_user_id: CALLER_AUTH_ID,
      organization_id: ORG_ID,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
      email: 'caller@example.com',
    },
  ];
  sessionUser = { id: CALLER_AUTH_ID };
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  provisionAccountMock.mockReset().mockResolvedValue(account(true));
  limitMock.mockReset().mockResolvedValue(undefined);
  activationMock.mockReset().mockResolvedValue({ success: true });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/organisatoren — who may add', () => {
  it('answers 401 without a session and provisions nothing', async () => {
    sessionUser = null;

    const result = await post();

    expect(result.status).toBe(401);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it('answers 403 for an organizer of another organization', async () => {
    const result = await post(body({ organization_id: OTHER_ORG_ID }));

    expect(result.status).toBe(403);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it.each([[['guide']], [['pilgrim']]])('answers 403 for a %j caller', async (role) => {
    db.tables.users[0].role = role;

    const result = await post();

    expect(result.status).toBe(403);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it('lets an admin acting for the organization add an organizer, with no stored creator', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'admin-db-1' };

    const result = await post();

    expect(result.status).toBe(200);
    expect(db.tables.users.at(-1)).toMatchObject({ created_by: null, role: ['organizer'] });
  });

  it('answers 400 on a malformed body', async () => {
    const result = await post({ organization_id: ORG_ID, email: 'not-an-address' });

    expect(result.status).toBe(400);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it('answers 429 after ten additions from one address in the window', async () => {
    const { POST } = await import('@/app/api/organisatoren/route');
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      provisionAccountMock.mockResolvedValue({ ...account(true), authUserId: `auth-${attempt}` });
      const sameIp = new NextRequest('https://preview.test/api/organisatoren', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.250.0.1' },
        body: JSON.stringify(body({ email: `o${attempt}@example.com` })),
      });
      statuses.push((await POST(sameIp)).status);
    }

    expect(statuses.slice(0, 10).every((status) => status === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('POST /api/organisatoren — what happens', () => {
  it('provisions the login with the caller as actor and writes the users row server-side', async () => {
    const result = await post();

    expect(result.status).toBe(200);
    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'nieuw@example.com',
      organizationId: ORG_ID,
      role: 'organizer',
      actorAuthUserId: CALLER_AUTH_ID,
    });
    expect(db.tables.users.at(-1)).toMatchObject({
      auth_user_id: 'auth-new',
      organization_id: ORG_ID,
      email: 'nieuw@example.com',
      role: ['organizer'],
      created_by: 'users-caller',
    });
  });

  it('answers the same body for a new and an existing login', async () => {
    const created = await post(body({ email: 'a@example.com' }));
    provisionAccountMock.mockResolvedValue(account(false));
    const existing = await post(body({ email: 'b@example.com' }));

    expect(existing).toEqual(created);
    expect(JSON.stringify(created.json)).not.toMatch(/auth-|created|userId/);
  });

  it('sends the activation mail only to a login that never signed in', async () => {
    await post(body({ email: 'a@example.com' }));
    provisionAccountMock.mockResolvedValue(account(false, false));
    await post(body({ email: 'b@example.com' }));

    expect(activationMock).toHaveBeenCalledTimes(1);
    expect(activationMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'a@example.com' }),
    );
  });

  it('adds the organizer role to an existing users row of the same login', async () => {
    provisionAccountMock.mockResolvedValue(account(false));
    db.tables.users.push({
      id: 'users-guide',
      auth_user_id: 'auth-existing',
      organization_id: ORG_ID,
      role: ['guide'],
      login_app_id: null,
      status: 'active',
      email: 'nieuw@example.com',
    });

    const result = await post();

    expect(result.status).toBe(200);
    expect(db.tables.users.find((row) => row.id === 'users-guide')?.role).toEqual([
      'guide',
      'organizer',
    ]);
  });

  it('refuses when the plan is full, before any login is provisioned', async () => {
    const { LimitReachedError } = await vi.importActual<typeof OrganizerManageModule>(
      '@/lib/services/organization/organizer-manage-service',
    );
    limitMock.mockRejectedValue(
      new LimitReachedError({ currentCount: 2, maxOrganizers: 2, reason: 'Limiet bereikt.' }),
    );

    const result = await post();

    expect(result).toEqual({
      status: 409,
      json: { code: 'ORGANIZER_LIMIT_REACHED', error: 'Limiet bereikt.' },
    });
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/organisatoren — failures', () => {
  function seedDuplicateRow() {
    db.tables.users.push({
      id: 'users-other',
      auth_user_id: 'auth-someone-else',
      organization_id: ORG_ID,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
      email: 'nieuw@example.com',
    });
  }

  it('removes a login it created when the users row cannot be written', async () => {
    seedDuplicateRow();

    const result = await post();

    expect(result.status).toBe(409);
    expect(result.json.code).toBe('DUPLICATE_IN_ORGANIZATION');
    expect(db.deletedLogins).toEqual(['auth-new']);
  });

  it('never removes a login that existed before the request', async () => {
    provisionAccountMock.mockResolvedValue(account(false));
    seedDuplicateRow();

    const result = await post();

    expect(result.status).toBe(409);
    expect(db.deletedLogins).toEqual([]);
  });

  it('answers a generic Dutch 500 without backend text when provisioning fails', async () => {
    const { ProvisionAccountError } = await vi.importActual<typeof ProvisionAccountModule>(
      '@/lib/auth/provision-account',
    );
    provisionAccountMock.mockRejectedValue(new ProvisionAccountError(500, 'internal_error'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await post();

    expect(result.status).toBe(500);
    expect(result.json.error).toContain('Er is een fout opgetreden');
    expect(JSON.stringify(result.json)).not.toMatch(/provision|internal_error/);
  });
});
