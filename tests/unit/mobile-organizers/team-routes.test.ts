import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type Row, type TwoLoginDb } from '../../stubs/two-login-db';

import type * as ProvisionAccountModule from '@/lib/auth/provision-account';

// Card #817: "Mobiele organisatoren" on Mijn organisatie. The real org guard and
// the real services run against one store with the backend's login rules.

const OWN_APP = '11111111-1111-4111-8111-111111111111';
const PLAIN = '22222222-2222-4222-8222-222222222222';
const PERSON = '33333333-3333-4333-8333-333333333333';
const APP = 'demotravel';
const EMAIL = 'fatima@example.test';
const ACTOR_LOGIN = 'actor-login';
const ACTOR_ROW = '44444444-4444-4444-8444-444444444444';

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;
const session = {
  auth: { getUser: async () => ({ data: { user: { id: ACTOR_LOGIN } }, error: null }) },
  rpc: async () => ({ data: null, error: null }),
};
const sendMail = vi.fn(async (..._args: unknown[]) => ({ success: true }));
const activationLink = vi.fn(async (..._args: unknown[]) => ({ kind: 'issued', link: 'link' }));
const limited = vi.fn(async (..._args: unknown[]) => null as Response | null);
let activated = false;
const provisioned = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => session }));
vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: async (input: Parameters<TwoLoginDb['provision']>[0]) => {
    provisioned(input);
    return db().provision(input);
  },
}));
vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLinkForAuthUser: (...args: unknown[]) => activationLink(...args),
  isSubjectActivated: async () => activated,
}));
vi.mock('@/lib/email', () => ({
  sendBrandedGuideActivationEmail: (...args: unknown[]) => sendMail(...args),
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ branding: { companyName: 'Company' } }),
}));
vi.mock('@/lib/helpers/account-creation-limit', () => ({
  refuseWhenAccountCreationLimited: (...args: unknown[]) => limited(...args),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const collection = await import('@/app/api/organizer/mobile-organizers/route');
const single = await import('@/app/api/organizer/mobile-organizers/[userId]/route');

const BASE = 'http://localhost/api/organizer/mobile-organizers';

function json(url: string, method: string, body?: unknown) {
  return new NextRequest(url, { method, body: body ? JSON.stringify(body) : undefined });
}

const list = (organizationId = OWN_APP) =>
  collection.GET(json(`${BASE}?organization_id=${organizationId}`, 'GET'));

const add = (organizationId = OWN_APP, extra: Row = {}) =>
  collection.POST(
    json(BASE, 'POST', {
      organization_id: organizationId,
      first_name: 'Fatima',
      last_name: 'Ali',
      email: EMAIL,
      ...extra,
    }),
  );

const context = (userId: string) => ({ params: Promise.resolve({ userId }) });

const setStatus = (status: string, extra: Row = {}) =>
  single.PATCH(
    json(`${BASE}/${PERSON}`, 'PATCH', { organization_id: OWN_APP, status, ...extra }),
    context(PERSON),
  );

const remove = (userId = PERSON, organizationId = OWN_APP) =>
  single.DELETE(
    json(`${BASE}/${userId}?organization_id=${organizationId}`, 'DELETE'),
    context(userId),
  );

function actorRow(patch: Row = {}) {
  return {
    id: ACTOR_ROW,
    organization_id: OWN_APP,
    auth_user_id: ACTOR_LOGIN,
    email: 'office@example.test',
    status: 'active',
    role: ['organizer'],
    login_app_id: null,
    ...patch,
  };
}

function person(role: string[], patch: Row = {}) {
  return {
    id: PERSON,
    organization_id: OWN_APP,
    auth_user_id: db().addLogin(APP, EMAIL),
    email: EMAIL,
    first_name: 'Fatima',
    last_name: 'Ali',
    status: 'active',
    role,
    login_app_id: APP,
    ...patch,
  };
}

const rowsOfEmail = () =>
  db()
    .users(OWN_APP)
    .filter((row) => row.email === EMAIL);
const stored = () =>
  db()
    .users(OWN_APP)
    .find((row) => row.id === PERSON);

beforeEach(() => {
  state.db = createTwoLoginDb({ [OWN_APP]: APP, [PLAIN]: null });
  db().tables.users = [actorRow()];
  activated = false;
  sendMail.mockClear();
  activationLink.mockClear();
  limited.mockClear();
  provisioned.mockClear();
});

describe('who may manage mobile organizers', () => {
  it.each([
    ['a marketer', { role: ['marketer'] }],
    ['a blocked organizer', { status: 'inactive' }],
    ['a begeleider', { role: ['guide'] }],
    ['an app organizer', { role: ['app_organizer'] }],
  ])('refuses %s on every route', async (_who, patch) => {
    db().tables.users = [actorRow(patch), person(['app_organizer'])];

    const answers = [await list(), await add(), await setStatus('inactive'), await remove()];

    expect(answers.map((answer) => answer.status)).toEqual([403, 403, 403, 403]);
    expect(stored()).toMatchObject({ status: 'active', role: ['app_organizer'] });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('refuses the organizer of another company', async () => {
    expect((await add(PLAIN)).status).toBe(403);
    expect((await list(PLAIN)).status).toBe(403);
  });
});

describe('adding a mobile organizer', () => {
  it('stores an active app organizer row on the app login and mails the activation', async () => {
    const answer = await add();

    expect(await answer.json()).toEqual({ success: true });
    expect(rowsOfEmail()).toEqual([
      expect.objectContaining({
        role: ['app_organizer'],
        status: 'active',
        login_app_id: APP,
        first_name: 'Fatima',
        created_by: ACTOR_ROW,
      }),
    ]);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: EMAIL, activationLink: 'link', isOrganizer: false }),
    );
  });

  it('says when the app has no account pages, so no activation mail went out', async () => {
    activationLink.mockResolvedValueOnce({ kind: 'account_pages_missing', link: '' });

    const answer = await add();

    expect(await answer.json()).toEqual({ success: true, accountPagesMissing: true });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('takes neither the role nor the status from the request', async () => {
    await add(OWN_APP, { role: ['organizer'], status: 'inactive' });

    expect(rowsOfEmail()).toEqual([
      expect.objectContaining({ role: ['app_organizer'], status: 'active' }),
    ]);
  });

  it('uses the Rihlaah login in a company without an app', async () => {
    db().tables.users = [actorRow({ organization_id: PLAIN })];

    await add(PLAIN);

    expect(db().users(PLAIN).at(-1)).toMatchObject({
      role: ['app_organizer'],
      login_app_id: null,
    });
  });

  it('is limited like every call that creates a login', async () => {
    limited.mockResolvedValueOnce(new Response(null, { status: 429 }));

    expect((await add()).status).toBe(429);
    expect(rowsOfEmail()).toEqual([]);
  });

  it.each([['organizer'], ['marketer']])(
    'refuses an address that is already %s in the company',
    async (role) => {
      db().tables.users?.push(person([role], { login_app_id: null }));

      const answer = await add();

      expect(answer.status).toBe(409);
      expect(await answer.json()).toMatchObject({ code: 'ALREADY_ORGANIZER' });
      expect(rowsOfEmail()).toHaveLength(1);
    },
  );

  it('adds the role to the row of the same login', async () => {
    db().tables.users?.push(person(['guide']));

    await add();

    expect(rowsOfEmail()).toEqual([
      expect.objectContaining({ role: ['guide', 'app_organizer'], status: 'active' }),
    ]);
  });

  it.each([
    ['a blocked pilgrim', 'pilgrim', 'inactive'],
    ['a blocked begeleider', 'guide', 'inactive'],
    ['a pending pilgrim', 'pilgrim', 'pending'],
  ])('asks before adding the role to %s', async (_who, role, status) => {
    db().tables.users?.push(person([role], { status }));

    const answer = await add();

    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ code: 'SHARED_ACCESS' });
    expect(rowsOfEmail()).toEqual([expect.objectContaining({ role: [role], status })]);
    // Refused before the backend is asked, so no "added" notice goes out.
    expect(provisioned).not.toHaveBeenCalled();
  });

  it('activates a confirmed pilgrim-only row, whose status follows the trips', async () => {
    db().tables.users?.push(person(['pilgrim'], { status: 'inactive' }));

    await add(OWN_APP, { confirm_shared_access: true });

    expect(rowsOfEmail()).toEqual([
      expect.objectContaining({ role: ['pilgrim', 'app_organizer'], status: 'active' }),
    ]);
  });

  it('does not unblock a begeleider with a confirmed add', async () => {
    db().tables.users?.push(person(['guide'], { status: 'inactive' }));

    await add(OWN_APP, { confirm_shared_access: true });

    expect(rowsOfEmail()).toEqual([
      expect.objectContaining({ role: ['guide', 'app_organizer'], status: 'inactive' }),
    ]);
  });

  it('asks too when only the row of the login, not its address, is blocked', async () => {
    db().tables.users?.push(person(['pilgrim'], { status: 'inactive', email: 'old@example.test' }));

    const answer = await add();

    expect(answer.status).toBe(409);
    expect(stored()).toMatchObject({ role: ['pilgrim'], status: 'inactive' });
  });

  it('refuses somebody who is a mobile organizer already', async () => {
    db().tables.users?.push(person(['app_organizer']));

    const answer = await add();

    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ code: 'ALREADY_MOBILE_ORGANIZER' });
  });

  it('removes the login it created when the row cannot be stored', async () => {
    db().failInsertInto = 'users';

    expect((await add()).status).toBe(500);
    expect(db().deletedLogins).toHaveLength(1);
  });
});

describe('the list', () => {
  it('shows only app organizer rows, with their other roles', async () => {
    db().tables.users?.push(person(['guide', 'app_organizer']));

    expect(await (await list()).json()).toEqual({
      organizers: [
        {
          id: PERSON,
          firstName: 'Fatima',
          lastName: 'Ali',
          email: EMAIL,
          status: 'active',
          signedIn: false,
          otherRoles: ['guide'],
        },
      ],
    });
  });
});

describe('the sign-in mark', () => {
  const signedIn = async () => (await (await list()).json()).organizers[0].signedIn;

  it('says nothing about an account that exists elsewhere', async () => {
    // The login has signed in and used a link for another company.
    activated = true;
    db().tables.users?.push(person(['app_organizer'], { last_login: null }));

    expect(await signedIn()).toBe(false);
  });

  it('is set once the person signed in since the row exists', async () => {
    db().tables.users?.push(person(['app_organizer'], { last_login: '2026-12-25T10:00:00Z' }));

    expect(await signedIn()).toBe(true);
  });
});

describe('blocking and unblocking', () => {
  it('changes only the status of that row', async () => {
    db().tables.users?.push(person(['app_organizer']));

    expect((await setStatus('inactive')).status).toBe(200);
    expect(stored()?.status).toBe('inactive');
    expect(db().users(OWN_APP)[0]?.status).toBe('active');
  });

  it('needs a confirmation when the row holds other roles too', async () => {
    db().tables.users?.push(person(['guide', 'app_organizer']));

    const refused = await setStatus('inactive');

    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ code: 'SHARED_ACCESS' });
    expect(stored()?.status).toBe('active');
    expect((await setStatus('inactive', { confirm_shared_access: true })).status).toBe(200);
    expect(stored()?.status).toBe('inactive');
  });

  it('cannot reach a row without the role', async () => {
    db().tables.users?.push(person(['guide']));

    expect((await setStatus('inactive')).status).toBe(404);
    expect(stored()?.status).toBe('active');
  });
});

describe('removing', () => {
  it('deletes a row that held only this role', async () => {
    db().tables.users?.push(person(['app_organizer']));

    expect((await remove()).status).toBe(200);
    expect(stored()).toBeUndefined();
  });

  it('strips only this role from a shared row', async () => {
    db().tables.users?.push(person(['pilgrim', 'app_organizer']));

    await remove();

    expect(stored()?.role).toEqual(['pilgrim']);
  });

  it('cannot reach a row without the role, or a row of another company', async () => {
    db().tables.users?.push(person(['guide']));

    expect((await remove()).status).toBe(404);
    expect((await remove(ACTOR_ROW)).status).toBe(404);
    expect(stored()?.role).toEqual(['guide']);
  });
});

describe('a role added while a change is under way', () => {
  const addGuideInBetween = () => {
    db().beforeNextWrite = () => {
      stored()!.role = ['app_organizer', 'guide'];
    };
  };

  it.each([
    ['blocking', () => setStatus('inactive')],
    ['removing', () => remove()],
  ])('is kept, and %s answers a conflict to try again', async (_what, change) => {
    db().tables.users?.push(person(['app_organizer']));
    addGuideInBetween();

    const answer = await change();

    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ code: 'CONFLICT' });
    expect(stored()).toMatchObject({ status: 'active', role: ['app_organizer', 'guide'] });
  });

  it('is kept when only this role is stripped from a shared row', async () => {
    db().tables.users?.push(person(['pilgrim', 'app_organizer']));
    db().beforeNextWrite = () => {
      stored()!.role = ['pilgrim', 'app_organizer', 'guide'];
    };

    expect((await remove()).status).toBe(409);
    expect(stored()?.role).toEqual(['pilgrim', 'app_organizer', 'guide']);
  });
});

// Card #819: nobody is added to a company whose app is disabled.
describe('adding a mobile organizer to a company with a disabled app', () => {
  const refusal = {
    code: 'APP_DISABLED',
    error: 'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
  };

  it('tells the staff why when provision-account refuses', async () => {
    const { ProvisionAccountError } = await import('@/lib/auth/provision-account');
    provisioned.mockImplementationOnce(() => {
      throw new ProvisionAccountError(409, 'app_disabled');
    });

    const response = await add();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(refusal);
  });

  it('tells the staff why when the database refuses the row', async () => {
    db().appDisabled = true;

    const response = await add();

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(refusal);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

// Card #819: 23514 has several reasons; only the detail says which one.
describe('a database rule that refuses the app organizer row', () => {
  const refuse = (details: string) => {
    db().peopleRefusal = { code: '23514', message: 'refused', details };
  };

  it.each([
    ['a new row', () => undefined],
    ['a row that gets the role', () => db().tables.users?.push(person(['guide']))],
  ])('names the role mix for %s', async (_what, seed) => {
    seed();
    refuse('role_mix');

    const response = await add();

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'ALREADY_ORGANIZER' });
  });

  it.each(['app_not_active', 'organization_sender', 'login_app'])(
    'answers %s with the general failure, not the role mix',
    async (details) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      refuse(details);

      const response = await add();

      expect(response.status).toBe(500);
      expect(await response.json()).not.toHaveProperty('code', 'ALREADY_ORGANIZER');
      expect(sendMail).not.toHaveBeenCalled();
    },
  );
});
