import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb } from './fake-account-db';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';
import type * as ProvisionAccountModule from '@/lib/auth/provision-account';

// Card #587: POST /api/pilgrims replaces /api/auth/create-user, the browser
// inserts and the /api/auth/delete-user rollback of "Nieuwe pelgrim".

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222';
const CALLER_AUTH_ID = 'auth-caller';

let db: FakeDb;
let sessionUser: { id: string } | null = null;
let ipCounter = 0;

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db.client }));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser }, error: null }) },
  }),
}));
const actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };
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

function pilgrim(overrides: Record<string, unknown> = {}) {
  return {
    first_name: 'Maryam',
    last_name: 'B',
    date_of_birth: '1990-01-01',
    nationality: 'NL',
    gender: 'female',
    preferred_language: 'Nederlands',
    email: 'Pelgrim@Example.com',
    mobile: '612345678',
    country_code: '+31',
    address: 'Straat 1',
    postal_code: '1011AA',
    city: 'Amsterdam',
    emergency_contact_relationship: '',
    emergency_contact_name: '',
    emergency_contact_mobile: '',
    passport_number: '',
    passport_expiry_date: '',
    wheelchair: false,
    registration_date: '2026-12-01',
    document_verification_status: 'Incomplete',
    app_version: '1.0.1',
    ...overrides,
  };
}

function body(overrides: Record<string, unknown> = {}) {
  return { organization_id: ORG_ID, status: 'inactive', pilgrim: pilgrim(), ...overrides };
}

async function post(payload: unknown = body()) {
  ipCounter += 1;
  const { POST } = await import('@/app/api/pilgrims/route');
  const response = await POST(
    new NextRequest('https://preview.test/api/pilgrims', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.${ipCounter}.1` },
      body: JSON.stringify(payload),
    }),
  );
  return { status: response.status, json: await response.json() };
}

function account(created: boolean) {
  return { authUserId: created ? 'auth-new' : 'auth-existing', created, neverSignedIn: created };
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
  db.tables.pilgrims = [];
  sessionUser = { id: CALLER_AUTH_ID };
  provisionAccountMock.mockReset().mockResolvedValue(account(true));
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/pilgrims — who may add', () => {
  it('answers 401 without a session', async () => {
    sessionUser = null;

    expect((await post()).status).toBe(401);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it('answers 403 for an organizer of another organization', async () => {
    expect((await post(body({ organization_id: OTHER_ORG_ID }))).status).toBe(403);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it.each([[['guide']], [['pilgrim']]])('answers 403 for a %j caller', async (role) => {
    db.tables.users[0].role = role;

    expect((await post()).status).toBe(403);
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/pilgrims — what happens', () => {
  it('writes users and pilgrims rows for the provisioned login', async () => {
    const result = await post();

    expect(result).toEqual({ status: 200, json: { success: true, pilgrim_id: 'pilgrims-1' } });
    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'pelgrim@example.com',
      organizationId: ORG_ID,
      role: 'pilgrim',
      actorAuthUserId: CALLER_AUTH_ID,
    });
    expect(db.tables.users.at(-1)).toMatchObject({
      auth_user_id: 'auth-new',
      role: ['pilgrim'],
      status: 'inactive',
      created_by: 'users-caller',
    });
    expect(db.tables.pilgrims[0]).toMatchObject({
      auth_user_id: 'auth-new',
      organization_id: ORG_ID,
      email: 'pelgrim@example.com',
    });
  });

  it('ignores account and organization fields smuggled into the pilgrim', async () => {
    await post(
      body({ pilgrim: pilgrim({ auth_user_id: 'auth-victim', organization_id: OTHER_ORG_ID }) }),
    );

    expect(db.tables.pilgrims[0]).toMatchObject({
      auth_user_id: 'auth-new',
      organization_id: ORG_ID,
    });
  });

  it('answers the same shape for a new and an existing login', async () => {
    const created = await post(body({ pilgrim: pilgrim({ email: 'a@example.com' }) }));
    provisionAccountMock.mockResolvedValue(account(false));
    const existing = await post(body({ pilgrim: pilgrim({ email: 'b@example.com' }) }));

    expect(Object.keys(existing.json)).toEqual(Object.keys(created.json));
    expect(existing.status).toBe(created.status);
    expect(JSON.stringify([created.json, existing.json])).not.toMatch(/auth-|created/);
  });
});

describe('POST /api/pilgrims — rollback', () => {
  function seedDuplicatePilgrim() {
    db.tables.pilgrims.push({
      id: 'pilgrims-old',
      organization_id: ORG_ID,
      email: 'pelgrim@example.com',
    });
  }

  it('removes its users row and the login it created when the pilgrim row fails', async () => {
    seedDuplicatePilgrim();

    const result = await post();

    expect(result.status).toBe(409);
    expect(result.json.code).toBe('DUPLICATE_IN_ORGANIZATION');
    expect(db.tables.users.map((row) => row.id)).toEqual(['users-caller']);
    expect(db.deletedLogins).toEqual(['auth-new']);
  });

  it('keeps a login that existed before the request', async () => {
    provisionAccountMock.mockResolvedValue(account(false));
    seedDuplicatePilgrim();

    expect((await post()).status).toBe(409);
    expect(db.deletedLogins).toEqual([]);
  });
});

describe('POST /api/pilgrims for a company with a disabled app (card #819)', () => {
  it('answers APP_DISABLED with the reason', async () => {
    const { ProvisionAccountError } = await import('@/lib/auth/provision-account');
    provisionAccountMock.mockRejectedValue(new ProvisionAccountError(409, 'app_disabled'));

    expect(await post()).toEqual({
      status: 409,
      json: {
        code: 'APP_DISABLED',
        error:
          'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
      },
    });
  });
});
