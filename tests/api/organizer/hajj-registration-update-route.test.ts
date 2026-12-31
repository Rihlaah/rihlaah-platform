import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerAuthError } from '@/lib/services/organizer/organizer-service-errors';

// Card #770: PATCH saves the whole registration until the conversion, in one call of the database
// function. The registration is read as the signed-in organiser first.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  updateHajjRegistration: vi.fn(),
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
  updateHajjRegistration: mocks.updateHajjRegistration,
}));

const { PATCH } = await import('@/app/api/organizer/hajj/registrations/[id]/route');

const ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PACKAGE_ID = '33333333-3333-4333-8333-333333333333';
const PERSON_ID = '22222222-2222-4222-8222-222222222222';
const CONTEXT = { params: Promise.resolve({ id: ID }) };

const MAIN = {
  id: '11111111-1111-4111-8111-111111111111',
  isMainApplicant: true,
  personType: 'adult',
  relationship: 'self',
  firstName: ' Aisha ',
  lastName: 'Jansen',
  gender: 'female',
  dateOfBirth: '1980-02-03',
  nationality: 'nl',
  email: '',
  phone: '',
  nusukAccountEmail: 'n@example.com',
  passportNumber: 'nx 123 4567',
  passportExpiryDate: '',
  roomType: '2-persoons',
};

const COMPANION = {
  ...MAIN,
  id: PERSON_ID,
  isMainApplicant: false,
  relationship: 'partner',
  firstName: 'Omar',
  passportNumber: 'AB7654321',
  nusukAccountEmail: '',
  roomType: '',
};

function values(overrides: Record<string, unknown> = {}) {
  return {
    contact: {
      firstName: 'Jan',
      lastName: 'Jansen',
      email: 'jan@example.com',
      phone: '0612345678',
    },
    address: {
      street: 'Teststraat',
      houseNumber: '1',
      postalCode: '1000AA',
      city: 'Amsterdam',
      countryCode: '',
    },
    emergency: { name: '', phone: '', relationship: '' },
    packageId: PACKAGE_ID,
    reportedPersonCount: '3',
    roomType: '',
    nusukReference: ' NSK-1 ',
    customerUpdatedAt: null,
    persons: [MAIN, COMPANION, { ...COMPANION, id: null, passportNumber: 'CD1234567' }],
    ...overrides,
  };
}

function request(body: unknown): NextRequest {
  return new NextRequest(`https://platform.test/api/organizer/hajj/registrations/${ID}`, {
    method: 'PATCH',
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-asked' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'u', organizationId: 'org-1' });
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjActionRegistration.mockResolvedValue({
    id: ID,
    status: 'new',
    customer_updated_at: null,
  });
  mocks.updateHajjRegistration.mockResolvedValue({ ok: true, data: { draft_id: 'secret' } });
});

describe('PATCH registration', () => {
  it('reads as the organiser first and saves in the shape of the database function', async () => {
    const response = await PATCH(request(values()), CONTEXT);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.fetchHajjActionRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.updateHajjRegistration.mock.invocationCallOrder[0],
    );
    const [{ registrationId, organizationId, payload }] =
      mocks.updateHajjRegistration.mock.calls[0];
    expect({ registrationId, organizationId }).toEqual({
      registrationId: ID,
      organizationId: 'org-1',
    });
    expect(payload).toMatchObject({
      package_id: PACKAGE_ID,
      reported_person_count: 3,
      room_type: null,
      nusuk_reference: 'NSK-1',
      contact: {
        first_name: 'Jan',
        last_name: 'Jansen',
        email: 'jan@example.com',
        phone: '0612345678',
      },
      address: { street: 'Teststraat', house_number: '1', postal_code: '1000AA' },
      emergency: { name: null, phone: null, relationship: null },
    });
    expect(payload.address).not.toHaveProperty('country_code');
  });

  it('sends the main applicant apart and every other traveller as a companion', async () => {
    await PATCH(request(values()), CONTEXT);

    const [{ payload }] = mocks.updateHajjRegistration.mock.calls[0];
    expect(payload.main_applicant).toEqual({
      first_name: 'Aisha',
      last_name: 'Jansen',
      gender: 'female',
      passport_number: 'NX1234567',
      date_of_birth: '1980-02-03',
      nationality: 'NL',
      passport_expiry_date: null,
      email: null,
      phone: null,
      nusuk_account_email: 'n@example.com',
      room_type: '2-persoons',
    });
    expect(payload.companions).toHaveLength(2);
    expect(payload.companions[0]).toMatchObject({
      id: PERSON_ID,
      person_type: 'adult',
      relationship: 'partner',
      first_name: 'Omar',
      room_type: null,
    });
    expect(payload.companions[1]).not.toHaveProperty('id');
    expect(JSON.stringify(payload)).not.toMatch(/_path/);
  });

  it.each([
    [
      'a missing contact name',
      { contact: { firstName: '', lastName: 'J', email: 'a@b.nl', phone: '06' } },
      'contact.firstName',
    ],
    [
      'a broken contact e-mail',
      { contact: { firstName: 'J', lastName: 'J', email: 'x', phone: '06' } },
      'contact.email',
    ],
    [
      'a main applicant without gender',
      { persons: [{ ...MAIN, gender: '' }, COMPANION] },
      'persons.0.gender',
    ],
    [
      'an impossible date',
      { persons: [{ ...MAIN, dateOfBirth: '03-02-1980' }] },
      'persons.0.dateOfBirth',
    ],
    ['no main applicant', { persons: [COMPANION] }, 'persons'],
    ['two main applicants', { persons: [MAIN, MAIN] }, 'persons'],
    ['an unknown room type', { roomType: 'suite' }, 'roomType'],
  ])('refuses %s and names the field', async (_label, change, field) => {
    const response = await PATCH(request(values(change)), CONTEXT);
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.code).toBe('INVALID_PAYLOAD');
    expect(body.fields).toContain(field);
    expect(mocks.updateHajjRegistration).not.toHaveBeenCalled();
  });

  // Card #860: a potential that was moved may not have a passport number yet.
  it('saves a main applicant without passport number', async () => {
    const persons = [{ ...MAIN, passportNumber: '' }, COMPANION];

    expect((await PATCH(request(values({ persons })), CONTEXT)).status).toBe(200);
    const [{ payload }] = mocks.updateHajjRegistration.mock.calls[0];
    expect(payload.main_applicant.passport_number).toBeNull();
  });

  it('names the passport number when a stored one is emptied', async () => {
    mocks.updateHajjRegistration.mockResolvedValue({ ok: false, code: 'INVALID_PAYLOAD' });
    const persons = [{ ...MAIN, passportNumber: '' }, COMPANION];

    const response = await PATCH(request(values({ persons })), CONTEXT);

    expect(response.status).toBe(422);
    expect((await response.json()).fields).toEqual(['persons.0.passportNumber']);
  });

  // Card #764: the number of travellers is known before their details are.
  it('saves a co-traveller who is not filled in yet', async () => {
    const blank = { firstName: '', lastName: '', gender: '', passportNumber: '' };

    const response = await PATCH(
      request(values({ persons: [MAIN, { ...COMPANION, ...blank }] })),
      CONTEXT,
    );

    expect(response.status).toBe(200);
    const [{ payload }] = mocks.updateHajjRegistration.mock.calls[0];
    expect(payload.companions[0]).toMatchObject({
      first_name: null,
      last_name: null,
      gender: null,
      passport_number: null,
    });
  });

  // Card #764: it says whose number it is, never who else has it.
  it.each([
    [
      'on another registration',
      { sort_order: 1, passport_number: 'AB7654321' },
      'Het paspoortnummer AB7654321 van Omar Jansen is al gebruikt voor dit seizoen. Controleer het nummer.',
    ],
    [
      'twice in this one',
      { sort_order: 1, passport_number: 'AB7654321', same_as_sort_order: 0 },
      'Het paspoortnummer AB7654321 van Omar Jansen is al ingevuld bij Aisha Jansen. Controleer het nummer.',
    ],
  ])('names the traveller of a passport number used %s', async (_label, detail, message) => {
    mocks.updateHajjRegistration.mockResolvedValue({
      ok: false,
      code: 'DUPLICATE_PASSPORT',
      details: JSON.stringify(detail),
    });

    const response = await PATCH(request(values()), CONTEXT);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'DUPLICATE_PASSPORT',
      error: message,
      fields: ['persons.1.passportNumber'],
    });
  });

  it('saves nothing without a sign-in or for a registration the organiser cannot read', async () => {
    mocks.authenticateOrganizer.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await PATCH(request(values()), CONTEXT)).status).toBe(401);

    mocks.fetchHajjActionRegistration.mockResolvedValue(null);
    expect((await PATCH(request(values()), CONTEXT)).status).toBe(404);
    expect(mocks.updateHajjRegistration).not.toHaveBeenCalled();
  });

  it.each([
    ['REGISTRATION_CONVERTED', 409],
    ['DUPLICATE_PASSPORT', 409],
    ['DUPLICATE_NUSUK_EMAIL', 409],
    ['TOO_MANY_PERSONS', 422],
    ['INVALID_ROOM_TYPE', 422],
    ['INVALID_PERSON_COUNT', 422],
    ['PACKAGE_NOT_FOUND', 422],
  ])('passes %s on with its own message', async (code, status) => {
    mocks.updateHajjRegistration.mockResolvedValue({ ok: false, code });

    const response = await PATCH(request(values()), CONTEXT);
    const body = await response.json();

    expect(response.status).toBe(status);
    expect(body.code).toBe(code);
    expect(body.error).toMatch(/\S/);
  });
});

const SAVED_AT = '2026-12-20T10:00:00.123456+00:00';
const SAVED_AGAIN_AT = '2026-12-20T10:00:00.123457+00:00';

describe('PATCH registration that the customer changed in the meantime', () => {
  function storedAt(customer_updated_at: string | null) {
    mocks.fetchHajjActionRegistration.mockResolvedValue({
      id: ID,
      status: 'package_bought',
      customer_updated_at,
    });
  }

  it.each([
    ['the customer saved since the load', SAVED_AGAIN_AT, SAVED_AT],
    ['the customer saved for the first time since the load', SAVED_AT, null],
    ['the stored moment is gone', null, SAVED_AT],
  ])('refuses the save when %s', async (_case, stored, loaded) => {
    storedAt(stored);

    const response = await PATCH(request(values({ customerUpdatedAt: loaded })), CONTEXT);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'CHANGED_BY_CUSTOMER',
      error:
        'De klant heeft de gegevens zojuist gewijzigd. Laad de registratie opnieuw en voer uw wijziging nogmaals door.',
    });
    expect(mocks.updateHajjRegistration).not.toHaveBeenCalled();
  });

  it('saves when the customer did not save since the load', async () => {
    storedAt(SAVED_AT);

    const response = await PATCH(request(values({ customerUpdatedAt: SAVED_AT })), CONTEXT);

    expect(response.status).toBe(200);
    const [{ payload }] = mocks.updateHajjRegistration.mock.calls[0];
    expect(JSON.stringify(payload)).not.toContain(SAVED_AT);
  });

  it('refuses a save that does not say what was loaded', async () => {
    const response = await PATCH(request(values({ customerUpdatedAt: undefined })), CONTEXT);
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.fields).toContain('customerUpdatedAt');
    expect(mocks.updateHajjRegistration).not.toHaveBeenCalled();
  });
});
