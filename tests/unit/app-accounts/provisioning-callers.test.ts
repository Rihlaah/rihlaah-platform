import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type Row, type TwoLoginDb } from '../../stubs/two-login-db';

import type * as ProvisionAccountModule from '@/lib/auth/provision-account';
import type { HajjAccountContext } from '@/lib/services/hajj-conversion/person-account';
import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

// Card #817: every flow that creates a login, against one store with the backend
// rules, for a company without an app (nothing changes) and one with its own app.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const PLAIN = 'org-plain';
const OWN_APP = 'org-own-app';
const APP = 'demotravel';
const EMAIL = 'fatima@example.test';
const DEPENDENT = '33333333-3333-4333-8333-333333333333';
const ACTOR = { authUserId: 'actor-login', actorId: 'actor-row' } as never;

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    rpc: (name: string, args: Row) => relink(name, args),
    auth: { getUser: async () => ({ data: { user: { id: 'actor-login' } }, error: null }) },
  }),
}));
vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: async (input: Parameters<TwoLoginDb['provision']>[0]) => {
    if (provisionRefusal) {
      throw provisionRefusal;
    }
    return db().provision(input);
  },
}));
vi.mock('@/lib/auth/organizer-caller', () => ({
  resolveOrganizerCaller: async () => ({
    actorId: 'actor-row',
    organizationId: callerOrganization,
    roles: ['organizer'],
  }),
}));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertOrgMembership: async () => ({ authUserId: 'actor-login' }),
}));
vi.mock('@/lib/services/organization/organizer-manage-service', () => ({
  assertOrganizerLimitNotReached: async () => undefined,
}));
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivationToUser: async () => ({ success: true }),
}));
vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: async () => ({ kind: 'already_activated' }),
}));
vi.mock('@/lib/services/guide/guide-email-handler', () => ({
  sendGuideEmail: async () => 'ok',
}));
vi.mock('@/lib/services/app-access/start-app-access', () => ({
  getsStartMail: () => false,
  startAppAccessOfPilgrim: async () => ({ statuses: [], withoutAccountPages: new Set() }),
}));
vi.mock('@/lib/i18n/server/booker-language', () => ({ rememberBookerLanguage: vi.fn() }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: async () => ({ branding: {} }),
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ branding: {} }),
}));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: vi.fn() }));
vi.mock('@/lib/email/account-activation', () => ({ sendBrandedActivationEmail: vi.fn() }));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));

const { AppDisabledError, isAppDisabled } = await import('@/lib/auth/app-disabled');
const { ProvisionAccountError } = await import('@/lib/auth/provision-account');
const { addOrganizer } = await import('@/lib/services/auth/add-organizer-service');
const { addPilgrim } = await import('@/lib/services/auth/add-pilgrim-service');
const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');
const { makePilgrimIndependent } = await import('@/lib/services/pilgrim/make-independent-service');
const { ensurePublicUser } = await import('@/lib/services/pilgrim/pilgrim-account-service');
const { makeHajjAccount } = await import('@/lib/services/hajj-conversion/person-account');
const { createAmendmentLogins } = await import('@/lib/services/booking/amendment/amendment-logins');
const { enrichPilgrimsWithAuth } =
  await import('@/lib/services/booking/booking-completion-service');
const { attachPilgrimsToImportedBooking } =
  await import('@/lib/services/import/csv-booking-pilgrim-attacher');

let callerOrganization = OWN_APP;
let provisionRefusal: Error | null = null;
let relinkError: { message: string } | null = null;

// rpc_make_pilgrim_independent, as far as the login goes.
async function relink(_name: string, args: Row) {
  if (!relinkError) {
    const pilgrim = db().tables.pilgrims.find((row) => row.id === args.p_pilgrim_id);
    Object.assign(pilgrim ?? {}, { auth_user_id: args.p_auth_user_id, email: args.p_email });
  }
  return { data: null, error: relinkError };
}

/** An organizer who signed in long ago, with the same address as the pilgrim to come. */
function seedOrganizer(organizationId: string): Row {
  const login = db().addLogin('rihlaah', EMAIL);
  const row: Row = {
    id: 'organizer-row',
    organization_id: organizationId,
    auth_user_id: login,
    login_app_id: null,
    email: EMAIL,
    role: ['organizer'],
    status: 'active',
  };
  db().tables.users.push(row);
  return { ...row };
}

const organizerRow = () => db().tables.users.find((row) => row.id === 'organizer-row');
const appRows = (organizationId: string) =>
  db()
    .users(organizationId)
    .filter((row) => row.login_app_id === APP);

const flows = {
  'booking completion': async (organizationId: string) => {
    const [pilgrim] = await enrichPilgrimsWithAuth({
      pilgrims: [{ booking_pilgrim_id: 'bp-1', first_name: 'F', last_name: 'B', email: EMAIL }],
      organizationId,
    });
    return pilgrim.auth_user_id;
  },
  amendment: async (organizationId: string) => {
    const person = { client_ref: 'new', email: EMAIL, first_name: 'F', last_name: 'B' };
    const logins = await createAmendmentLogins(
      { add: [person], replace: [] } as never,
      organizationId,
    );
    return logins.new;
  },
  'add pilgrim': async (organizationId: string) => {
    const id = await addPilgrim(
      {
        organization_id: organizationId,
        pilgrim: { email: EMAIL, first_name: 'F', last_name: 'B' },
      } as never,
      ACTOR,
    );
    return db().tables.pilgrims.find((row) => row.id === id)?.auth_user_id;
  },
  'create begeleider': async (organizationId: string) => {
    callerOrganization = organizationId;
    const result = await createGuide(organizationId, {
      email: EMAIL,
      first_name: 'F',
      last_name: 'B',
    });
    return db().tables.guides.find((row) => row.id === result.guideId)?.auth_user_id;
  },
  'make independent': async (organizationId: string) => {
    db().tables.pilgrims.push({
      id: DEPENDENT,
      organization_id: organizationId,
      auth_user_id: null,
    });
    const result = await makePilgrimIndependent(DEPENDENT, {
      email: EMAIL,
      mobile: '+31612345678',
    });
    expect(result.message).toContain('onafhankelijk gemaakt');
    return db().tables.pilgrims.find((row) => row.id === DEPENDENT)?.auth_user_id;
  },
  'hajj conversion': async (organizationId: string) => {
    db().tables.pilgrims.push({
      id: 'hajj',
      organization_id: organizationId,
      auth_user_id: null,
      email: EMAIL,
    });
    await makeHajjAccount('hajj', hajjContext(organizationId));
    return db().tables.pilgrims.find((row) => row.id === 'hajj')?.auth_user_id;
  },
};
type Flow = keyof typeof flows;
const FLOWS = Object.keys(flows) as Flow[];

function hajjContext(organizationId: string, mainAuthUserId: string | null = null) {
  return {
    organizationId,
    actorAuthUserId: 'actor-login',
    trip: { id: 't', name: 'Hadj', start_date: null, end_date: null },
    mainAuthUserId,
  } as unknown as HajjAccountContext;
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [PLAIN]: null, [OWN_APP]: APP });
  relinkError = null;
  provisionRefusal = null;
  callerOrganization = OWN_APP;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe.each(FLOWS)('%s for the address of an organizer', (flow) => {
  it('own app: leaves the organizer alone and makes a second row on the app login', async () => {
    const before = seedOrganizer(OWN_APP);

    const authUserId = await flows[flow](OWN_APP);

    expect(organizerRow()).toEqual(before);
    const [appRow, ...others] = appRows(OWN_APP);
    expect(others).toEqual([]);
    expect(authUserId).toBe(appRow.auth_user_id);
    expect(authUserId).not.toBe(before.auth_user_id);
    expect(appRow.role).toEqual([flow === 'create begeleider' ? 'guide' : 'pilgrim']);
  });

  it('own app: uses the app row that is already there', async () => {
    seedOrganizer(OWN_APP);
    const login = db().addLogin(APP, EMAIL);
    db().tables.users.push({
      id: 'app-row',
      organization_id: OWN_APP,
      auth_user_id: login,
      login_app_id: APP,
      email: EMAIL,
      role: ['guide'],
    });

    expect(await flows[flow](OWN_APP)).toBe(login);

    expect(db().users(OWN_APP)).toHaveLength(2);
  });

  it('no app: keeps the one row and its one login', async () => {
    const before = seedOrganizer(PLAIN);

    const authUserId = await flows[flow](PLAIN);

    expect(db().users(PLAIN)).toHaveLength(1);
    expect(authUserId).toBe(before.auth_user_id);
    expect(organizerRow()?.auth_user_id).toBe(before.auth_user_id);
    // Card #869: someone the organizer adds as a pilgrim gets that role too: the app goes by it.
    const addedRoles: Record<string, string[]> = {
      'create begeleider': ['guide'],
      'add pilgrim': ['pilgrim'],
    };
    expect(organizerRow()?.role).toEqual(['organizer', ...(addedRoles[flow] ?? [])]);
  });
});

describe('ensurePublicUser', () => {
  const person = { email: EMAIL, firstName: 'F', lastName: 'B' };

  // Card #816: the address of a row proves nothing about who the row belongs to.
  it('no app: never moves the row of another login to the returned login', async () => {
    const before = seedOrganizer(PLAIN);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const login = { authUserId: db().addLogin('rihlaah', EMAIL), appId: 'rihlaah' };

    await ensurePublicUser({ ...person, organizationId: PLAIN, login });

    expect(db().users(PLAIN)).toEqual([before]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('no app: links a row that has no login yet', async () => {
    seedOrganizer(PLAIN);
    organizerRow()!.auth_user_id = null;
    const login = { authUserId: db().addLogin('rihlaah', EMAIL), appId: 'rihlaah' };

    await ensurePublicUser({ ...person, organizationId: PLAIN, login });

    expect(db().users(PLAIN)).toHaveLength(1);
    expect(organizerRow()?.auth_user_id).toBe(login.authUserId);
  });

  it('never takes over the app row of another login with the same address', async () => {
    const other = db().addLogin(APP, 'old@example.test');
    db().tables.users.push({
      id: 'other',
      organization_id: OWN_APP,
      auth_user_id: other,
      login_app_id: APP,
      email: EMAIL,
      role: ['pilgrim'],
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const login = { authUserId: db().addLogin(APP, EMAIL), appId: APP };

    await ensurePublicUser({ ...person, organizationId: OWN_APP, login });

    expect(appRows(OWN_APP).map((row) => row.auth_user_id)).toEqual([other]);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe('dependents', () => {
  it('share the app login of the main booker, never the organizer login', async () => {
    const before = seedOrganizer(OWN_APP);
    db().tables.booking_pilgrims.push({ id: 'bp-main', type: 'main' });

    const [main, child] = await enrichPilgrimsWithAuth({
      pilgrims: [
        { booking_pilgrim_id: 'bp-main', first_name: 'F', last_name: 'B', email: EMAIL },
        {
          booking_pilgrim_id: 'bp-child',
          first_name: 'C',
          last_name: 'B',
          use_main_booker_data: true,
        },
      ],
      organizationId: OWN_APP,
    });

    expect(child.auth_user_id).toBe(main.auth_user_id);
    expect(child.auth_user_id).toBe(appRows(OWN_APP)[0].auth_user_id);
    expect(organizerRow()).toEqual(before);
  });

  it('hajj conversion: a traveller without an address gets the main app login', async () => {
    seedOrganizer(OWN_APP);
    const main = await flows['hajj conversion'](OWN_APP);
    db().tables.pilgrims.push({
      id: 'child',
      organization_id: OWN_APP,
      auth_user_id: null,
      email: null,
    });

    const outcome = await makeHajjAccount('child', hajjContext(OWN_APP, main as string));

    expect(outcome).toBe('linked');
    expect(db().tables.pilgrims.find((row) => row.id === 'child')?.auth_user_id).toBe(main);
    expect(db().users(OWN_APP)).toHaveLength(2);
  });
});

describe('CSV import', () => {
  it.each([
    [OWN_APP, APP],
    [PLAIN, 'rihlaah'],
  ])('%s: links the pilgrim to a login of %s and touches no users row', async (org, app) => {
    const before = seedOrganizer(org);

    await attachPilgrimsToImportedBooking({
      organizationId: org,
      actorAuthUserId: 'actor-login',
      bookingId: 'booking',
      pilgrimRefs: [{ bookingPilgrimId: 'bp', row: { pilgrim_email: EMAIL } as never }],
    });

    const completion = db().rpcCalls.find((call) => call.name.includes('complete_booking'));
    const [pilgrim] = completion?.args.p_pilgrims_data as Row[];
    expect(pilgrim.auth_user_id).toMatch(new RegExp(`^login-${app}-`));
    expect(db().users(org)).toEqual([before]);
  });
});

describe('add organizer', () => {
  const input = (organizationId: string) =>
    ({
      organization_id: organizationId,
      email: EMAIL,
      first_name: 'F',
      last_name: 'B',
      status: 'active',
    }) as never;

  it('own app: gives a pilgrim of the app a second row on the Rihlaah login', async () => {
    const appLogin = await flows['booking completion'](OWN_APP);
    const pilgrimRow = { ...appRows(OWN_APP)[0] };

    await addOrganizer(input(OWN_APP), ACTOR);

    expect(appRows(OWN_APP)).toEqual([pilgrimRow]);
    const organizer = db()
      .users(OWN_APP)
      .find((row) => row.login_app_id === null);
    expect(organizer?.role).toEqual(['organizer']);
    expect(organizer?.auth_user_id).not.toBe(appLogin);
  });

  it('no app: adds the role to the row of the pilgrim', async () => {
    await flows['booking completion'](PLAIN);

    await addOrganizer(input(PLAIN), ACTOR);

    expect(
      db()
        .users(PLAIN)
        .map((row) => row.role),
    ).toEqual([['pilgrim', 'organizer']]);
  });
});

describe('rollback of a login this request created', () => {
  it.each(['add pilgrim', 'create begeleider'] as const)(
    '%s: removes only the new app login, never the organizer',
    async (flow) => {
      const before = seedOrganizer(OWN_APP);
      db().failInsertInto = flow === 'add pilgrim' ? 'pilgrims' : 'guides';

      await flows[flow](OWN_APP).catch(() => undefined);

      expect(db().deletedLogins).toHaveLength(1);
      expect(db().deletedLogins[0]).toMatch(/^login-demotravel-/);
      expect(db().users(OWN_APP)).toEqual([before]);
    },
  );

  it('make independent: a refused relink removes only the new app login', async () => {
    const before = seedOrganizer(OWN_APP);
    db().tables.pilgrims.push({ id: DEPENDENT, organization_id: OWN_APP, auth_user_id: null });
    relinkError = { message: 'EMAIL_IN_USE' };

    const result = await makePilgrimIndependent(DEPENDENT, {
      email: EMAIL,
      mobile: '+31612345678',
    });

    expect(result.success).toBe(false);
    expect(db().deletedLogins).toHaveLength(1);
    expect(db().users(OWN_APP)).toEqual([before]);
  });

  it.each(['add pilgrim', 'create begeleider'] as const)(
    '%s: keeps an app login that existed before',
    async (flow) => {
      db().addLogin(APP, EMAIL);
      db().failInsertInto = flow === 'add pilgrim' ? 'pilgrims' : 'guides';

      await flows[flow](OWN_APP).catch(() => undefined);

      expect(db().deletedLogins).toEqual([]);
    },
  );

  it('create begeleider: keeps the new login when a booking took it meanwhile', async () => {
    db().failInsertInto = 'guides';
    const provision = db().provision;
    db().provision = async (input) => {
      const account = await provision(input);
      db().tables.pilgrims.push({ id: 'booked', auth_user_id: account.authUserId });
      return account;
    };

    await flows['create begeleider'](OWN_APP);

    expect(db().deletedLogins).toEqual([]);
  });

  it('a begeleider still on the Rihlaah login is refused and leaves no app login behind', async () => {
    const login = db().addLogin('rihlaah', EMAIL);
    const guide = { id: 'g', organization_id: OWN_APP, auth_user_id: login, email: EMAIL };
    db().tables.guides.push(guide);

    const result = await createGuide(OWN_APP, { email: EMAIL, first_name: 'F', last_name: 'B' });

    expect(result.success).toBe(false);
    expect(db().tables.guides).toEqual([guide]);
    expect(db().deletedLogins).toHaveLength(1);
    expect(db().users(OWN_APP)).toEqual([]);
  });
});

// Card #819: nobody is added to a company whose app is disabled, whether provision-account or the
// database says so.
const APP_DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';

describe.each([
  [
    'provision-account',
    () => {
      provisionRefusal = new ProvisionAccountError(409, 'app_disabled');
    },
  ],
  [
    'the database',
    () => {
      db().appDisabled = true;
    },
  ],
])('a disabled app refused by %s', (_who, refuse) => {
  it.each(['booking completion', 'amendment', 'add pilgrim'] as const)(
    '%s fails with the disabled app',
    async (flow) => {
      refuse();

      const error = await flows[flow](OWN_APP).catch((thrown: unknown) => thrown);

      expect(isAppDisabled(error)).toBe(true);
      expect(db().users(OWN_APP)).toHaveLength(0);
    },
  );

  it('create begeleider tells the staff why', async () => {
    refuse();

    const result = await createGuide(OWN_APP, { email: EMAIL, first_name: 'F', last_name: 'B' });

    expect(result).toEqual({ success: false, message: APP_DISABLED });
    expect(db().tables.guides).toHaveLength(0);
  });

  it('make independent tells the staff why', async () => {
    db().tables.pilgrims.push({ id: DEPENDENT, organization_id: OWN_APP, auth_user_id: null });
    refuse();

    const result = await makePilgrimIndependent(DEPENDENT, {
      email: EMAIL,
      mobile: '+31612345678',
    });

    expect(result).toEqual({ success: false, message: APP_DISABLED });
  });

  it('hajj conversion reports it per traveller', async () => {
    db().tables.pilgrims.push({ id: 'hajj', organization_id: OWN_APP, email: EMAIL });
    refuse();

    expect(await makeHajjAccount('hajj', hajjContext(OWN_APP))).toBe('app_disabled');
  });

  it('CSV import fails with the disabled app', async () => {
    db().tables.pilgrims.push({ id: 'p', organization_id: OWN_APP });
    if (_who === 'provision-account') {
      refuse();
    } else {
      provisionRefusal = new AppDisabledError();
    }

    const error = await attachPilgrimsToImportedBooking({
      organizationId: OWN_APP,
      actorAuthUserId: 'actor-login',
      bookingId: 'b',
      pilgrimRefs: [{ bookingPilgrimId: 'bp-1', row: { pilgrim_email: EMAIL } as never }],
    }).catch((thrown: unknown) => thrown);

    expect(isAppDisabled(error)).toBe(true);
  });
});

// The pilgrim link of a conversion is a write on `pilgrims`, which the database refuses too.
describe('linking a login to a pilgrim for a disabled app', () => {
  it('keeps the reason of the refusal', async () => {
    const { linkPilgrimLogin } =
      await import('@/lib/repositories/hajj-conversion-store-repository');
    db().tables.pilgrims.push({ id: 'p', organization_id: OWN_APP, auth_user_id: null });
    db().appDisabled = true;

    const error = await linkPilgrimLogin({
      pilgrimId: 'p',
      organizationId: OWN_APP,
      authUserId: 'login',
    }).catch((thrown: unknown) => thrown);

    expect(isAppDisabled(error)).toBe(true);
  });
});
