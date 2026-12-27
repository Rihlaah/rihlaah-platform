import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #772: "Omzetten". The registration is read as the signed-in organiser; then the database
// function converts it, and the platform copies the files, sets up the accounts and mails the
// applicant. None of these steps can undo or hide the conversion.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  convertHajjRegistrationRpc: vi.fn(),
  copyHajjDocuments: vi.fn(),
  makeHajjAccount: vi.fn(),
  startHajjAppAccess: vi.fn(),
  readHajjLogin: vi.fn(),
  sendHajjAllocation: vi.fn(),
  getOrganizationBranding: vi.fn(),
  raiseOrgAlert: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ marker: 'admin' }) }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  fetchHajjActionRegistration: mocks.fetchHajjActionRegistration,
}));
vi.mock('@/lib/repositories/hajj-conversion-repository', () => ({
  convertHajjRegistrationRpc: mocks.convertHajjRegistrationRpc,
}));
vi.mock('@/lib/services/hajj-conversion/copy-documents', () => ({
  copyHajjDocuments: mocks.copyHajjDocuments,
}));
vi.mock('@/lib/services/hajj-conversion/person-account', () => ({
  makeHajjAccount: mocks.makeHajjAccount,
  readHajjLogin: mocks.readHajjLogin,
}));
vi.mock('@/lib/services/hajj-conversion/app-access', () => ({
  startHajjAppAccess: mocks.startHajjAppAccess,
}));
vi.mock('@/lib/email/hajj-allocation', () => ({ sendHajjAllocation: mocks.sendHajjAllocation }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: mocks.getOrganizationBranding,
}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: mocks.raiseOrgAlert }));

const { POST } = await import('@/app/api/organizer/hajj/registrations/[id]/conversion/route');

const ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const CONTEXT = { params: Promise.resolve({ id: ID }) };
const TRIP = { id: 'trip-1', name: 'Hadj 2027', start_date: '2027-05-10', end_date: '2027-06-01' };
const REGISTRATION = {
  id: ID,
  status: 'package_bought',
  registration_number: 'HJ-2027-0042',
  contact_first_name: 'Ahmed',
  contact_last_name: 'Ali',
  contact_email: 'contact@example.test',
  persons: [
    { id: 'person-1', first_name: 'Ahmed', last_name: 'Ali' },
    { id: 'person-2', first_name: 'Sara', last_name: 'Ali' },
  ],
};

function converted(personId: string, pilgrimId: string, extra: object = {}) {
  return {
    person_id: personId,
    pilgrim_id: pilgrimId,
    is_main_applicant: personId === 'person-1',
    email: null,
    matched_by: 'new',
    already_on_trip: false,
    ...extra,
  };
}

const DOCUMENTS = [
  { person_id: 'person-1', pilgrim_id: 'pilgrim-1', kind: 'passport', source_path: 'drafts/x' },
];

function copy(outcome: string, kind = 'passport') {
  return { personId: 'person-1', pilgrimId: 'pilgrim-1', name: 'Ahmed Ali', kind, outcome };
}

function request(): NextRequest {
  return new NextRequest(
    `https://platform.test/api/organizer/hajj/registrations/${ID}/conversion`,
    {
      method: 'POST',
      headers: { authorization: 'Bearer token', 'x-organization-id': 'org-asked' },
    },
  );
}

function nothingWasDone() {
  expect(mocks.copyHajjDocuments).not.toHaveBeenCalled();
  expect(mocks.makeHajjAccount).not.toHaveBeenCalled();
  expect(mocks.sendHajjAllocation).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'auth-1', organizationId: 'org-1' });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjActionRegistration.mockResolvedValue(REGISTRATION);
  mocks.convertHajjRegistrationRpc.mockResolvedValue({
    ok: true,
    data: {
      registration_id: ID,
      trip: TRIP,
      persons: [
        converted('person-1', 'pilgrim-1'),
        converted('person-2', 'pilgrim-2', { already_on_trip: true }),
      ],
      documents: DOCUMENTS,
    },
  });
  mocks.copyHajjDocuments.mockResolvedValue([copy('copied')]);
  mocks.makeHajjAccount.mockResolvedValue('own');
  mocks.startHajjAppAccess.mockImplementation(async (travellers: { account: string }[]) =>
    travellers.map((traveller) => ({
      ...traveller,
      account: traveller.account === 'own' ? 'invited' : traveller.account,
    })),
  );
  mocks.readHajjLogin.mockResolvedValue('auth-main');
  mocks.sendHajjAllocation.mockResolvedValue({ success: true });
  mocks.getOrganizationBranding.mockResolvedValue({ branding: { companyName: 'Al Noor' } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST conversion', () => {
  it('converts only after reading the registration as the organiser', async () => {
    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(200);
    expect(mocks.fetchHajjActionRegistration).toHaveBeenCalledWith(USER_CLIENT, {
      registrationId: ID,
      organizationId: 'org-1',
    });
    expect(mocks.convertHajjRegistrationRpc).toHaveBeenCalledWith({
      registrationId: ID,
      actorAuthUserId: 'auth-1',
    });
    expect(mocks.fetchHajjActionRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.convertHajjRegistrationRpc.mock.invocationCallOrder[0],
    );
  });

  it('copies the files, sets up each account and mails the applicant once', async () => {
    const response = await POST(request(), CONTEXT);

    expect(mocks.copyHajjDocuments).toHaveBeenCalledWith(
      DOCUMENTS,
      new Map([
        ['person-1', 'Ahmed Ali'],
        ['person-2', 'Sara Ali'],
      ]),
    );
    const context = { organizationId: 'org-1', actorAuthUserId: 'auth-1' };
    expect(mocks.makeHajjAccount.mock.calls).toEqual([
      ['pilgrim-1', { ...context, mainAuthUserId: null }],
      ['pilgrim-2', { ...context, mainAuthUserId: 'auth-main' }],
    ]);
    expect(mocks.readHajjLogin).toHaveBeenCalledWith('pilgrim-1', 'org-1');
    expect(mocks.sendHajjAllocation).toHaveBeenCalledTimes(1);
    expect(mocks.sendHajjAllocation).toHaveBeenCalledWith({
      to: 'contact@example.test',
      organizationId: 'org-1',
      props: {
        branding: { companyName: 'Al Noor' },
        contactName: 'Ahmed Ali',
        registrationNumber: 'HJ-2027-0042',
        tripName: 'Hadj 2027',
        travellerNames: ['Ahmed Ali', 'Sara Ali'],
        startDate: '2027-05-10',
        endDate: '2027-06-01',
      },
    });
    expect(await response.json()).toEqual({
      registrationNumber: 'HJ-2027-0042',
      mailAddress: 'contact@example.test',
      trip: { id: 'trip-1', name: 'Hadj 2027', startDate: '2027-05-10', endDate: '2027-06-01' },
      persons: [
        {
          personId: 'person-1',
          name: 'Ahmed Ali',
          firstName: 'Ahmed',
          isMainApplicant: true,
          account: 'invited',
          alreadyOnTrip: false,
        },
        {
          personId: 'person-2',
          name: 'Sara Ali',
          firstName: 'Sara',
          isMainApplicant: false,
          account: 'invited',
          alreadyOnTrip: true,
        },
      ],
      documents: [{ personId: 'person-1', name: 'Ahmed Ali', kind: 'passport', outcome: 'copied' }],
      mail: 'sent',
    });
    expect(mocks.raiseOrgAlert).not.toHaveBeenCalled();
  });
});

describe('POST conversion: travellers without an e-mail address', () => {
  it('sets up the main applicant first, so that the others can be linked', async () => {
    mocks.convertHajjRegistrationRpc.mockResolvedValue({
      ok: true,
      data: {
        registration_id: ID,
        trip: TRIP,
        persons: [converted('person-2', 'pilgrim-2'), converted('person-1', 'pilgrim-1')],
        documents: [],
      },
    });
    mocks.makeHajjAccount.mockResolvedValueOnce('own').mockResolvedValueOnce('linked');

    const body = await (await POST(request(), CONTEXT)).json();

    expect(mocks.makeHajjAccount.mock.calls.map(([pilgrimId]) => pilgrimId)).toEqual([
      'pilgrim-1',
      'pilgrim-2',
    ]);
    expect(body.persons.map((line: { account: string }) => line.account)).toEqual([
      'invited',
      'linked',
    ]);
    expect(mocks.raiseOrgAlert).not.toHaveBeenCalled();
  });

  it('raises the account alert for a traveller who could not be linked', async () => {
    mocks.makeHajjAccount.mockResolvedValueOnce('own').mockResolvedValueOnce('no_email');

    await POST(request(), CONTEXT);

    expect(mocks.raiseOrgAlert.mock.calls.map(([, alert]) => alert)).toEqual([
      expect.objectContaining({ pilgrimId: 'pilgrim-2', title: 'Hadj: account niet aangemaakt' }),
    ]);
  });
});

describe('POST conversion: refused', () => {
  it.each([
    ['ALREADY_CONVERTED', 409],
    ['HAJJ_MODULE_DISABLED', 409],
    ['REGISTRATION_NOT_FOUND', 404],
  ])('passes on %s', async (code, status) => {
    mocks.convertHajjRegistrationRpc.mockResolvedValue({ ok: false, code, details: null });

    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(status);
    expect((await response.json()).code).toBe(code);
    nothingWasDone();
  });

  it('answers what is missing, with the names of the travellers', async () => {
    mocks.convertHajjRegistrationRpc.mockResolvedValue({
      ok: false,
      code: 'REGISTRATION_INCOMPLETE',
      details: '[{"code":"PERSON_FIELD_MISSING","field":"photo","person_id":"person-2"}]',
    });

    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'REGISTRATION_INCOMPLETE',
      missing: [
        {
          code: 'PERSON_FIELD_MISSING',
          field: 'photo',
          personId: 'person-2',
          personName: 'Sara Ali',
        },
      ],
    });
    nothingWasDone();
  });

  it('answers an empty list when the detail cannot be read', async () => {
    mocks.convertHajjRegistrationRpc.mockResolvedValue({
      ok: false,
      code: 'REGISTRATION_INCOMPLETE',
      details: 'not json',
    });

    expect((await (await POST(request(), CONTEXT)).json()).missing).toEqual([]);
  });

  it('does not convert what the organiser cannot read', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(null);

    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(404);
    expect(mocks.convertHajjRegistrationRpc).not.toHaveBeenCalled();
  });

  it('does not convert while the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(409);
    expect(mocks.convertHajjRegistrationRpc).not.toHaveBeenCalled();
  });
});

describe('POST conversion: a step after the conversion fails', () => {
  it('reports the files and accounts and raises an alert per pilgrim', async () => {
    mocks.copyHajjDocuments.mockResolvedValue([copy('failed'), copy('failed', 'pasfoto')]);
    mocks.makeHajjAccount.mockResolvedValueOnce('own').mockResolvedValue('failed');

    const response = await POST(request(), CONTEXT);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.documents.map((line: { outcome: string }) => line.outcome)).toEqual([
      'failed',
      'failed',
    ]);
    expect(body.persons[1].account).toBe('failed');
    expect(mocks.raiseOrgAlert.mock.calls.map(([, alert]) => alert)).toEqual([
      expect.objectContaining({
        organizationId: 'org-1',
        tripId: 'trip-1',
        pilgrimId: 'pilgrim-1',
        category: 'documentation',
        title: 'Hadj: document niet overgenomen',
        message: expect.stringContaining('de paspoortkopie en de pasfoto van Ahmed Ali'),
        actionLink: '/dashboard/organisator/pelgrims/pilgrim-1',
      }),
      expect.objectContaining({
        pilgrimId: 'pilgrim-2',
        category: 'operational',
        title: 'Hadj: account niet aangemaakt',
        message: expect.stringContaining('Sara Ali'),
      }),
    ]);
  });

  it.each([
    ['is refused', () => mocks.sendHajjAllocation.mockResolvedValue({ success: false })],
    ['throws', () => mocks.sendHajjAllocation.mockRejectedValue(new Error('down'))],
    ['has no branding', () => mocks.getOrganizationBranding.mockRejectedValue(new Error('down'))],
  ])('answers the conversion when the mail %s', async (_label, arrange) => {
    arrange();

    const response = await POST(request(), CONTEXT);

    expect(response.status).toBe(200);
    expect((await response.json()).mail).toBe('failed');
  });

  it('says that there is no address to mail', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue({ ...REGISTRATION, contact_email: '' });

    expect((await (await POST(request(), CONTEXT)).json()).mail).toBe('no_address');
    expect(mocks.sendHajjAllocation).not.toHaveBeenCalled();
  });

  it('answers the conversion when the alert cannot be raised', async () => {
    mocks.copyHajjDocuments.mockResolvedValue([copy('failed')]);
    mocks.raiseOrgAlert.mockRejectedValue(new Error('down'));

    expect((await POST(request(), CONTEXT)).status).toBe(200);
  });
});
