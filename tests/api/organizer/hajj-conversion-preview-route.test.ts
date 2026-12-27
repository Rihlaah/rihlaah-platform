import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerAuthError } from '@/lib/services/organizer/organizer-service-errors';

// Card #772: the check screen of "Omzetten naar reis". The registration is read as the signed-in
// organiser first; only then does the service role ask what a conversion would do.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  previewHajjConversionRpc: vi.fn(),
  fetchPilgrimLogins: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  fetchHajjActionRegistration: mocks.fetchHajjActionRegistration,
}));
vi.mock('@/lib/repositories/hajj-traveller-repository', () => ({
  fetchPilgrimLogins: mocks.fetchPilgrimLogins,
}));
vi.mock('@/lib/repositories/hajj-conversion-repository', () => ({
  previewHajjConversionRpc: mocks.previewHajjConversionRpc,
}));

const { GET } = await import('@/app/api/organizer/hajj/registrations/[id]/conversion/route');

const ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const CONTEXT = { params: Promise.resolve({ id: ID }) };

const NOBODY = {
  field: null,
  personId: null,
  personName: null,
  sortOrder: null,
  expiryDate: null,
};
const AHMED = { ...NOBODY, personId: 'person-1', personName: 'Ahmed Ali', sortOrder: 0 };

function request(): NextRequest {
  return new NextRequest(
    `https://platform.test/api/organizer/hajj/registrations/${ID}/conversion`,
    {
      headers: { authorization: 'Bearer token', 'x-organization-id': 'org-asked' },
    },
  );
}

function person(overrides: object) {
  return {
    person_id: 'person-1',
    first_name: 'Ahmed',
    last_name: 'Ali',
    is_main_applicant: true,
    room_type: '2-persoons',
    matched_pilgrim: null,
    already_on_trip: false,
    ...overrides,
  };
}

function preview(overrides: object = {}) {
  return {
    ok: true,
    data: {
      registration_id: ID,
      status: 'package_bought',
      trip: { id: 'trip-1', name: 'Hadj 2027', start_date: '2027-05-10', end_date: '2027-06-01' },
      persons: [person({})],
      missing: [],
      ...overrides,
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'auth-1', organizationId: 'org-1' });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjActionRegistration.mockResolvedValue({
    id: ID,
    status: 'package_bought',
    registration_number: 'HAJ-1',
    season_id: 'season-1',
    contact_first_name: 'Ahmed',
    contact_last_name: 'Ali',
    contact_email: 'contact@example.test',
    package: { name: 'A1800' },
    persons: [
      {
        id: 'person-1',
        email: 'ahmed@example.test',
        first_name: 'Ahmed',
        last_name: 'Ali',
        sort_order: 0,
        relationship: 'self',
        passport_expiry_date: '2027-09-30',
      },
    ],
  });
  mocks.fetchPilgrimLogins.mockResolvedValue([]);
  mocks.previewHajjConversionRpc.mockResolvedValue(preview());
});

describe('GET conversion preview', () => {
  it('reads the registration as the organiser before asking the database function', async () => {
    const response = await GET(request(), CONTEXT);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.fetchHajjActionRegistration).toHaveBeenCalledWith(USER_CLIENT, {
      registrationId: ID,
      organizationId: 'org-1',
    });
    expect(mocks.previewHajjConversionRpc).toHaveBeenCalledWith(ID);
    expect(mocks.fetchHajjActionRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.previewHajjConversionRpc.mock.invocationCallOrder[0],
    );
    expect(await response.json()).toEqual({
      registrationNumber: 'HAJ-1',
      name: 'Ahmed Ali',
      seasonId: 'season-1',
      packageName: 'A1800',
      roomType: '2-persoons',
      trip: { id: 'trip-1', name: 'Hadj 2027', startDate: '2027-05-10', endDate: '2027-06-01' },
      persons: [
        {
          personId: 'person-1',
          name: 'Ahmed Ali',
          firstName: 'Ahmed',
          email: 'contact@example.test',
          relationship: null,
          isMainApplicant: true,
          roomType: '2-persoons',
          match: null,
          alreadyOnTrip: false,
          account: 'own',
        },
      ],
      missing: [],
    });
  });

  it('warns when the matched e-mail address belongs to another name', async () => {
    mocks.previewHajjConversionRpc.mockResolvedValue(
      preview({
        persons: [
          person({
            matched_pilgrim: {
              id: 'p-1',
              first_name: 'Fatima',
              last_name: 'Ali',
              matched_by: 'email',
            },
            already_on_trip: true,
          }),
        ],
      }),
    );

    const [first] = (await (await GET(request(), CONTEXT)).json()).persons;

    expect(first.match).toEqual({ name: 'Fatima Ali', by: 'email', nameDiffers: true });
    expect(first.alreadyOnTrip).toBe(true);
  });

  it.each([
    ['the same name in other letters', 'email', ' ahmed ', 'ALI'],
    ['a match of an earlier conversion', 'previous', 'Fatima', 'Ali'],
  ])('does not warn for %s', async (_label, matchedBy, firstName, lastName) => {
    mocks.previewHajjConversionRpc.mockResolvedValue(
      preview({
        persons: [
          person({
            matched_pilgrim: {
              id: 'p-1',
              first_name: firstName,
              last_name: lastName,
              matched_by: matchedBy,
            },
          }),
        ],
      }),
    );

    const [first] = (await (await GET(request(), CONTEXT)).json()).persons;

    expect(first.match.nameDiffers).toBe(false);
  });

  it('names the traveller of everything missing', async () => {
    mocks.previewHajjConversionRpc.mockResolvedValue(
      preview({
        trip: null,
        missing: [
          { code: 'PACKAGE_TRIP_MISSING' },
          { code: 'PERSON_FIELD_MISSING', field: 'photo', person_id: 'person-1' },
          { code: 'PASSPORT_NOT_VALID', person_id: 'person-1' },
          { code: 'COMPANION_MISSING', sort_order: 2 },
        ],
      }),
    );

    const body = await (await GET(request(), CONTEXT)).json();

    expect(body.trip).toBeNull();
    expect(body.missing).toEqual([
      { code: 'PACKAGE_TRIP_MISSING', ...NOBODY },
      { ...AHMED, code: 'PERSON_FIELD_MISSING', field: 'photo' },
      { ...AHMED, code: 'PASSPORT_NOT_VALID', expiryDate: '2027-09-30' },
      { code: 'COMPANION_MISSING', ...NOBODY, sortOrder: 2 },
    ]);
  });

  it('answers 409 while the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await GET(request(), CONTEXT);

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('HAJJ_MODULE_DISABLED');
    expect(mocks.previewHajjConversionRpc).not.toHaveBeenCalled();
  });

  it('answers 404 for a registration the organiser cannot read', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(null);

    const response = await GET(request(), CONTEXT);

    expect(response.status).toBe(404);
    expect(mocks.previewHajjConversionRpc).not.toHaveBeenCalled();
  });

  it('answers 401 without a session', async () => {
    mocks.authenticateOrganizer.mockRejectedValue(new OrganizerAuthError('x'));

    const response = await GET(request(), CONTEXT);

    expect(response.status).toBe(401);
    expect(mocks.previewHajjConversionRpc).not.toHaveBeenCalled();
  });

  it('passes on a refusal of the database function', async () => {
    mocks.previewHajjConversionRpc.mockResolvedValue({
      ok: false,
      code: 'REGISTRATION_NOT_FOUND',
      details: null,
    });

    const response = await GET(request(), CONTEXT);

    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe('REGISTRATION_NOT_FOUND');
  });
});

// Card #772: a traveller has an account of their own, or is linked to the main applicant's.
const MAIN_PILGRIM = { id: 'p-1', email: 'ahmed@example.test', auth_user_id: 'auth-main' };

function twoTravellers(email: string | null, matched: boolean) {
  const match = (id: string) =>
    matched ? { id, first_name: 'Ahmed', last_name: 'Ali', matched_by: 'previous' } : null;
  mocks.fetchHajjActionRegistration.mockResolvedValue({
    id: ID,
    status: 'package_bought',
    persons: [
      { id: 'person-1', email: null },
      { id: 'person-2', email },
    ],
  });
  mocks.previewHajjConversionRpc.mockResolvedValue(
    preview({
      persons: [
        person({ matched_pilgrim: match('p-1') }),
        person({
          person_id: 'person-2',
          is_main_applicant: false,
          matched_pilgrim: match('p-2'),
        }),
      ],
    }),
  );
}

async function accounts(): Promise<string[]> {
  const body = await (await GET(request(), CONTEXT)).json();
  return body.persons.map((line: { account: string }) => line.account);
}

describe('GET conversion preview: whose account', () => {
  it.each([
    ['an e-mail address', 'sara@example.test', 'own'],
    ['only spaces as address', '  ', 'linked'],
    ['no e-mail address', null, 'linked'],
  ])('judges a new traveller with %s', async (_label, email, expected) => {
    twoTravellers(email, false);

    // The main applicant has the contact address.
    expect(await accounts()).toEqual(['own', expected]);
    expect(mocks.fetchPilgrimLogins).not.toHaveBeenCalled();
  });

  it.each([
    ['has an e-mail address', { email: 'sara@example.test', auth_user_id: null }, 'own'],
    ['signs in alone', { email: null, auth_user_id: 'auth-sara' }, 'own'],
    ['was linked before', { email: null, auth_user_id: 'auth-main' }, 'linked'],
    ['has neither', { email: null, auth_user_id: null }, 'linked'],
  ])('judges an existing pilgrim who %s', async (_label, pilgrim, expected) => {
    twoTravellers(null, true);
    mocks.fetchPilgrimLogins.mockResolvedValue([MAIN_PILGRIM, { id: 'p-2', ...pilgrim }]);

    expect(await accounts()).toEqual(['own', expected]);
    expect(mocks.fetchPilgrimLogins).toHaveBeenCalledWith(USER_CLIENT, {
      organizationId: 'org-1',
      pilgrimIds: ['p-1', 'p-2'],
    });
  });
});

// The conversion writes an entered address only to a pilgrim without a login.
describe('GET conversion preview: an address entered for an existing pilgrim', () => {
  it.each([
    ['was linked before', 'auth-main', 'linked'],
    ['has no login yet', null, 'own'],
  ])('judges a pilgrim who %s', async (_label, authUserId, expected) => {
    twoTravellers('sara@example.test', true);
    mocks.fetchPilgrimLogins.mockResolvedValue([
      MAIN_PILGRIM,
      { id: 'p-2', email: null, auth_user_id: authUserId },
    ]);

    expect(await accounts()).toEqual(['own', expected]);
  });
});
