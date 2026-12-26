// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingRefusalError } from '@/lib/services/booking/booking-errors';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import {
  ORG_ID,
  OTHER_ORG_ID,
  segment,
  SITE_ID,
  SITE_KEY,
  siteRequest,
  siteTables,
} from './site-fixtures';

import type { CompletionBooking } from '@/lib/services/booking/completion-booking';
import type { CompletionTokenScope } from '@/lib/services/booking/completion-token-scope';

// The complete-profile endpoints: a client website shows and saves the form behind the link of a
// mail. The services that save are our own page's and have their own tests; here they are fakes.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  fetchTokenWithBooking: vi.fn(),
  loadBookedExtras: vi.fn(),
  fetchScope: vi.fn(),
  fetchLanguages: vi.fn(),
  processCompletion: vi.fn(),
  saveDraft: vi.fn(),
  uploadDraft: vi.fn(),
  uploadPhoto: vi.fn(),
  saveExtras: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/booking/completion-booking', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchTokenWithBooking: mocks.fetchTokenWithBooking,
  loadBookedExtras: mocks.loadBookedExtras,
}));
vi.mock('@/lib/services/booking/completion-token-scope', () => ({
  fetchCompletionTokenScope: mocks.fetchScope,
}));
vi.mock('@/lib/services/booking/completion-spoken-languages', () => ({
  fetchCompletionSpokenLanguages: mocks.fetchLanguages,
}));
vi.mock('@/lib/services/booking/booking-completion-service', () => ({
  processCompletion: mocks.processCompletion,
}));
vi.mock('@/lib/services/booking/booking-draft-service', () => ({
  saveDraft: mocks.saveDraft,
  uploadDraft: mocks.uploadDraft,
}));
vi.mock('@/lib/services/booking/booking-photo-draft-service', () => ({
  uploadPassportPhotoDraft: mocks.uploadPhoto,
}));
vi.mock('@/lib/services/booking/booking-extras-service', () => ({
  saveBookingExtrasAssignments: mocks.saveExtras,
}));

const routes = {
  open: (await import('@/app/api/sites/v1/complete-profile/open/route')).POST,
  draft: (await import('@/app/api/sites/v1/complete-profile/draft/route')).POST,
  submit: (await import('@/app/api/sites/v1/complete-profile/submit/route')).POST,
};
const uploadRoute = (await import('@/app/api/sites/v1/complete-profile/upload/route')).POST;

const TOKEN = 'geheim-van-de-link';
const MAIN = 'aaaaaaaa-0000-4000-8000-000000000001';
const ADULT = 'aaaaaaaa-0000-4000-8000-000000000002';
const BABY = 'aaaaaaaa-0000-4000-8000-000000000003';
const DOCUMENT_URL = 'https://storage.test/pilgrim-documents/drafts/secret.jpg';
const VERSION = 4;

const ALL_PERSONS: CompletionTokenScope = { isPartial: false, bookingPilgrimIds: [] };

function person(overrides: Record<string, unknown>) {
  return {
    id: MAIN,
    type: 'dependent',
    first_name: 'Samira',
    last_name: 'El Amrani',
    email: null,
    passport_number: null,
    preferred_roomtype: null,
    person_type_label: 'Volwassenen',
    passport_document_url: DOCUMENT_URL,
    passport_photo_url: DOCUMENT_URL,
    ...overrides,
  };
}

function booking(overrides: Partial<CompletionBooking> = {}): CompletionBooking {
  return {
    id: 'booking-1',
    booking_number: 'demo-travel-20261',
    total_amount: 9999,
    deposit_amount: 100,
    payment_status: 'paid',
    booking_status: 'confirmed',
    organization_id: ORG_ID,
    version: VERSION,
    room_selection: [
      { room_type_label: '2-persoonskamer', quantity: 1 },
      { room_type_label: '1-persoonskamer', quantity: 1 },
    ],
    person_types_snapshot: [
      { name: 'Volwassenen', active: true, sortOrder: 1, room_places: 1, category: 'adult' },
      { name: "Baby's", active: true, sortOrder: 2, room_places: 0, category: 'infant' },
    ],
    trip: {
      id: 'trip-1',
      trip_name: 'Umrah eind december',
      start_date: '2026-12-22',
      end_date: '2027-01-05',
    },
    booking_pilgrims: [
      person({
        id: BABY,
        first_name: '(nog invullen)',
        person_type_label: "Baby's",
        person_type_category: 'infant',
      }),
      person({ id: ADULT, first_name: 'Mede-reiziger', last_name: null }),
      person({
        id: MAIN,
        type: 'main',
        first_name: 'Yusuf',
        email: 'yusuf@example.test',
        passport_number: 'NX1',
        preferred_roomtype: '2-persoonskamer',
        nationality: 'Nederlandse',
        emergency_contact_relationship: 'Partner',
        medical_conditions: '["Epilepsie","Oude omschrijving"]',
        spoken_languages: ['nl', 'xx'],
      }),
    ],
    ...overrides,
  };
}

function link(overrides: Record<string, unknown> = {}) {
  return {
    token: TOKEN,
    expires_at: '2999-01-01T00:00:00Z',
    used_at: null,
    bookings: { organization_id: ORG_ID },
    ...overrides,
  };
}

function seedLink(overrides: Record<string, unknown> = {}) {
  mocks.db = createFakeDb({ ...siteTables(), booking_completion_tokens: [link(overrides)] });
}

function post(name: keyof typeof routes, body: unknown, headers: Record<string, string> = {}) {
  return routes[name](
    siteRequest(`/complete-profile/${name}`, { method: 'POST', body, headers }),
    segment({}),
  );
}

function submitted(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    first_name: 'Samira',
    last_name: 'El Amrani',
    birthdate: '1987-11-30',
    gender: 'female',
    nationality: 'Nederlandse',
    phone: '0612345678',
    country_code: 'NL',
    address: 'Voorbeeldstraat 8',
    postal_code: '1012 AB',
    city: 'Amsterdam',
    passport_number: 'NX2',
    passport_expiry_date: '2031-08-02',
    emergency_contact_name: 'Karim',
    emergency_contact_mobile: '0698765432',
    emergency_contact_relationship: 'Familie',
    medical_conditions: ['Geen medische aandoeningen'],
    wheelchair: false,
    spoken_languages: ['nl'],
    ...overrides,
  };
}

function submission(overrides: Record<string, unknown> = {}) {
  return {
    token: TOKEN,
    version: VERSION,
    persons: [
      submitted(MAIN, { email: 'yusuf@example.test', room: '2-persoonskamer' }),
      submitted(ADULT, { email: 'samira@example.test', room: '1-persoonskamer' }),
      submitted(BABY, { use_main_booker_contact: true }),
    ],
    extras: [],
    ...overrides,
  };
}

async function problemPaths(response: Response): Promise<string[]> {
  expect(response.status).toBe(400);
  const { code, details } = await response.json();
  expect(code).toBe('VALIDATION_FAILED');
  return details.map(({ path }: { path: string }) => path);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.fetchTokenWithBooking.mockImplementation(async () => ({
    token: {},
    booking: booking(),
  }));
  mocks.fetchScope.mockResolvedValue(ALL_PERSONS);
  mocks.fetchLanguages.mockResolvedValue(['nl', 'ar']);
  mocks.loadBookedExtras.mockResolvedValue([]);
  seedLink();
});

describe('the link, the same for every endpoint', () => {
  const bodies = {
    open: { token: TOKEN },
    draft: { token: TOKEN, persons: [{ id: MAIN }] },
    submit: submission(),
  };
  const names = Object.keys(bodies) as (keyof typeof bodies)[];

  function expectNothingSaved() {
    for (const save of [mocks.saveDraft, mocks.processCompletion, mocks.saveExtras]) {
      expect(save).not.toHaveBeenCalled();
    }
  }

  it.each(names)('%s: a link of another organization is not found', async (name) => {
    seedLink({ bookings: { organization_id: OTHER_ORG_ID } });
    const response = await post(name, bodies[name]);
    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe('NOT_FOUND');
    expect(mocks.fetchTokenWithBooking).not.toHaveBeenCalled();
    expectNothingSaved();
  });

  it.each(names)('%s: an unknown link gets the same answer', async (name) => {
    seedLink({ token: 'another' });
    expect((await post(name, bodies[name])).status).toBe(404);
    expectNothingSaved();
  });

  it.each(names)('%s: a used and an expired link are told apart', async (name) => {
    seedLink({ used_at: '2026-01-01T00:00:00Z', expires_at: '2026-01-02T00:00:00Z' });
    const used = await post(name, bodies[name]);
    expect([used.status, (await used.json()).code]).toEqual([410, 'LINK_USED']);

    seedLink({ expires_at: '2026-01-02T00:00:00Z' });
    const expired = await post(name, bodies[name]);
    expect([expired.status, (await expired.json()).code]).toEqual([410, 'LINK_EXPIRED']);
    expectNothingSaved();
  });

  it.each(names)('%s: an unknown field is refused', async (name) => {
    const paths = await problemPaths(
      await post(name, { ...bodies[name], organization_id: OTHER_ORG_ID }),
    );
    expect(paths).toEqual(['']);
  });

  it.each(names)('%s: is limited per site and visitor', async (name) => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
    expect((await post(name, bodies[name])).status).toBe(429);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:completion-${name}` }),
    );
  });

  it.each(names)('%s: needs the site key', async (name) => {
    const request = siteRequest(`/complete-profile/${name}`, {
      method: 'POST',
      key: null,
      body: bodies[name],
    });
    expect((await routes[name](request, segment({}))).status).toBe(401);
  });

  it('alerts when the form cannot be read, without the token', async () => {
    mocks.fetchTokenWithBooking.mockRejectedValue(new Error('database down'));
    expect((await post('open', bodies.open)).status).toBe(500);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify([
      mocks.sendAlert.mock.calls,
      vi.mocked(console.error).mock.calls,
    ]);
    expect(logged).not.toContain(TOKEN);
  });
});

describe('POST /complete-profile/open', () => {
  async function open(headers: Record<string, string> = {}) {
    const response = await post('open', { token: TOKEN }, headers);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    return response.json();
  }

  it('answers the booking and its persons, main booker first', async () => {
    const view = await open();
    expect(view.booking).toEqual({
      number: 'demo-travel-20261',
      version: VERSION,
      trip: { name: 'Umrah eind december', start_date: '2026-12-22', end_date: '2027-01-05' },
    });
    expect(view.persons.map(({ id }: { id: string }) => id)).toEqual([MAIN, ADULT, BABY]);
    expect(view.main_booker).toBeNull();
    expect(view.rooms).toEqual([
      { name: '2-persoonskamer', places: 1 },
      { name: '1-persoonskamer', places: 1 },
    ]);
  });

  it('only says that a document is there, never where', async () => {
    const view = await open();
    expect(view.persons[0]).toMatchObject({
      has_passport_document: true,
      has_passport_photo: true,
    });
    expect(JSON.stringify(view)).not.toContain('storage.test');
  });

  it('leaves out prices and the organization', async () => {
    const text = JSON.stringify(await open());
    expect(text).not.toContain('9999');
    expect(text).not.toContain(ORG_ID);
  });

  it('asks again for what the organizer left open or the form does not offer', async () => {
    const { persons } = await open();
    expect(persons[1]).toMatchObject({ first_name: '', last_name: '' });
    expect(persons[0]).toMatchObject({
      nationality: 'Nederlandse',
      emergency_contact_relationship: null,
      spoken_languages: ['nl'],
    });
  });

  it('says who is asked for languages (#752)', async () => {
    const { persons } = await open();
    expect(
      persons.map((shown: { asks_spoken_languages: boolean }) => shown.asks_spoken_languages),
    ).toEqual([true, true, false]);
  });

  it('keeps a medical condition that is not in the list', async () => {
    const { persons } = await open();
    expect(persons[0].medical_conditions).toEqual(['Epilepsie', 'Oude omschrijving']);
  });

  it('says who chooses a room', async () => {
    const { persons } = await open();
    expect(persons.map((entry: { needs_room: boolean }) => entry.needs_room)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('shows the choices in the language of the visitor, with Dutch values', async () => {
    const dutch = (await open()).options;
    const english = (await open({ 'accept-language': 'en' })).options;
    expect(dutch.nationalities[0]).toEqual({ value: 'Nederlandse', label: 'Nederlandse' });
    expect(english.nationalities[0]).toEqual({ value: 'Nederlandse', label: 'Dutch' });
    expect(dutch.spoken_languages).toEqual([
      { value: 'nl', label: 'Nederlands' },
      { value: 'ar', label: 'Arabisch (العربية)' },
    ]);
  });

  it('says which extras still have to be divided', async () => {
    mocks.loadBookedExtras.mockResolvedValue([
      {
        extra_code: 'bag',
        extra_name: 'Extra bagage',
        booked_quantity: 2,
        assigned_quantity: 0,
        assignments: [],
      },
      {
        extra_code: 'dinner',
        extra_name: 'Diner',
        booked_quantity: 3,
        assigned_quantity: 3,
        assignments: [{ booking_pilgrim_id: MAIN, quantity: 1 }],
      },
    ]);
    const { extras } = await open();
    expect(extras).toEqual([
      {
        code: 'bag',
        name: 'Extra bagage',
        quantity: 2,
        needs_assignment: true,
        assignments: [],
      },
      {
        code: 'dinner',
        name: 'Diner',
        quantity: 3,
        needs_assignment: false,
        assignments: [{ person_id: MAIN, quantity: 1 }],
      },
    ]);
  });

  it('a link for some persons shows only those, with the main booker to copy from', async () => {
    mocks.fetchScope.mockResolvedValue({ isPartial: true, bookingPilgrimIds: [ADULT] });
    const view = await open();
    expect(view.persons.map(({ id }: { id: string }) => id)).toEqual([ADULT]);
    expect(view.main_booker).toMatchObject({ first_name: 'Yusuf' });
    expect(view.rooms).toEqual([{ name: '1-persoonskamer', places: 1 }]);
  });
});

describe('POST /complete-profile/draft', () => {
  it('saves what is filled in and leaves the rest alone', async () => {
    const persons = [
      { id: ADULT, first_name: 'Samira', birthdate: '', gender: 'female', wheelchair: true },
    ];
    const response = await post('draft', { token: TOKEN, persons });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'saved' });
    expect(mocks.saveDraft).toHaveBeenCalledWith({
      token: TOKEN,
      pilgrims: [
        expect.objectContaining({
          booking_pilgrim_id: ADULT,
          first_name: 'Samira',
          birthdate: null,
          gender: 'female',
          wheelchair_usage: true,
        }),
      ],
    });
  });

  it('refuses a date that does not exist and a document address', async () => {
    const persons = [{ id: ADULT, birthdate: '1987-02-31' }];
    expect(await problemPaths(await post('draft', { token: TOKEN, persons }))).toEqual([
      'persons.0.birthdate',
    ]);
    const withAddress = [{ id: ADULT, passport_document_url: DOCUMENT_URL }];
    expect(await problemPaths(await post('draft', { token: TOKEN, persons: withAddress }))).toEqual(
      ['persons.0'],
    );
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });
});

describe('POST /complete-profile/submit', () => {
  it('completes the booking', async () => {
    const response = await post('submit', submission());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'completed',
      booking_number: 'demo-travel-20261',
    });
    const [{ token, pilgrims, expectedVersion }] = mocks.processCompletion.mock.calls[0];
    expect([token, expectedVersion]).toEqual([TOKEN, VERSION]);
    expect(pilgrims[1]).toMatchObject({
      booking_pilgrim_id: ADULT,
      email: 'samira@example.test',
      preferred_roomtype: '1-persoonskamer',
      use_main_booker_data: false,
      wheelchair_usage: false,
    });
    expect(mocks.saveExtras).not.toHaveBeenCalled();
  });

  it('a person who shares the contact details has no address of their own', async () => {
    const [main, adult, baby] = submission().persons;
    const persons = [main, adult, { ...baby, email: 'yusuf@example.test' }];
    await post('submit', submission({ persons }));
    const { pilgrims } = mocks.processCompletion.mock.calls[0][0];
    expect(pilgrims[2]).toMatchObject({ use_main_booker_data: true, email: undefined });
  });

  it('the main booker cannot share their own details', async () => {
    const [main, adult, baby] = submission().persons;
    const persons = [{ ...main, email: null, use_main_booker_contact: true }, adult, baby];
    expect(await problemPaths(await post('submit', submission({ persons })))).toEqual([
      'persons.0.email',
    ]);
  });

  it('divides the extras before it completes', async () => {
    const extras = [{ code: 'bag', assignments: [{ person_id: MAIN, quantity: 2 }] }];
    await post('submit', submission({ extras }));
    expect(mocks.saveExtras).toHaveBeenCalledWith({
      token: TOKEN,
      extras: [{ extra_code: 'bag', assignments: [{ booking_pilgrim_id: MAIN, quantity: 2 }] }],
    });
    expect(mocks.saveExtras.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.processCompletion.mock.invocationCallOrder[0],
    );
  });

  it('refuses an e-mail address that two persons share', async () => {
    const [main, adult, baby] = submission().persons;
    const persons = [main, { ...adult, email: 'YUSUF@example.test' }, baby];
    expect(await problemPaths(await post('submit', submission({ persons })))).toEqual([
      'persons.1.email',
    ]);
  });

  it('refuses a missing person, and a person of another booking', async () => {
    const [main, adult, baby] = submission().persons;
    const incomplete = submission({ persons: [main, adult] });
    expect(await problemPaths(await post('submit', incomplete))).toEqual(['persons']);
    const stranger = { ...baby, id: 'aaaaaaaa-0000-4000-8000-00000000000f' };
    const foreign = submission({ persons: [main, adult, stranger] });
    expect(await problemPaths(await post('submit', foreign))).toEqual(['persons']);
  });

  it('refuses a full room, a missing room and an unknown room', async () => {
    const [main, adult, baby] = submission().persons;
    for (const room of ['2-persoonskamer', null, 'Suite']) {
      const persons = [main, { ...adult, room }, baby];
      expect(await problemPaths(await post('submit', submission({ persons })))).toEqual([
        'persons.1.room',
      ]);
    }
  });

  it('refuses a person without a passport copy', async () => {
    const withoutCopy = booking();
    withoutCopy.booking_pilgrims![1].passport_document_url = null;
    mocks.fetchTokenWithBooking.mockResolvedValue({ token: {}, booking: withoutCopy });
    expect(await problemPaths(await post('submit', submission()))).toEqual([
      'persons.1.passport_document',
    ]);
    expect(mocks.processCompletion).not.toHaveBeenCalled();
  });

  it('refuses an incomplete person', async () => {
    const [main, adult, baby] = submission().persons;
    const persons = [main, { ...adult, city: ' ' }, baby];
    expect(await problemPaths(await post('submit', submission({ persons })))).toEqual([
      'persons.1.city',
    ]);
  });

  it('needs a language of everyone except a baby (#752)', async () => {
    const [main, adult, baby] = submission().persons;
    const silentBaby = { ...baby, spoken_languages: [] };
    const silentAdult = { ...adult, spoken_languages: [] };
    const refused = await post('submit', submission({ persons: [main, silentAdult, silentBaby] }));
    expect(await problemPaths(refused)).toEqual(['persons.1.spoken_languages']);
    expect(mocks.processCompletion).not.toHaveBeenCalled();

    const accepted = await post('submit', submission({ persons: [main, adult, silentBaby] }));
    expect(accepted.status).toBe(200);
    expect(mocks.processCompletion.mock.calls[0][0].pilgrims[2].spoken_languages).toEqual([]);
  });

  it.each([
    ['BOOKING_VERSION_CONFLICT', 409, {}],
    ['PASSPORT_PHOTO_MISSING', 422, { booking_pilgrim_ids: [ADULT] }],
  ] as const)('passes on the refusal %s', async (code, _status, extra) => {
    mocks.processCompletion.mockRejectedValue(new BookingRefusalError(code, { ...extra }));
    const response = await post('submit', submission());
    expect(await response.json()).toMatchObject({ code, ...extra });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });
});

describe('POST /complete-profile/upload', () => {
  function upload(fields: Record<string, string | File>) {
    const form = new FormData();
    Object.entries(fields).forEach(([name, value]) => form.append(name, value));
    const request = new NextRequest(
      'https://app.rihlaah.test/api/sites/v1/complete-profile/upload',
      {
        method: 'POST',
        headers: { authorization: `Bearer ${SITE_KEY}`, 'x-forwarded-for': '198.51.100.7' },
        body: form,
      },
    );
    return uploadRoute(request, segment({}));
  }
  const file = new File(['x'], 'paspoort.jpg', { type: 'image/jpeg' });

  it.each([
    ['passport', 'uploadDraft', 'uploadPhoto'],
    ['photo', 'uploadPhoto', 'uploadDraft'],
  ] as const)('stores a %s without answering its address', async (kind, used, unused) => {
    mocks[used].mockResolvedValue({ success: true, url: DOCUMENT_URL });
    const response = await upload({ token: TOKEN, person_id: ADULT, kind, file });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'stored' });
    expect(mocks[used]).toHaveBeenCalledWith(
      expect.objectContaining({ token: TOKEN, bookingPilgrimId: ADULT }),
    );
    expect(mocks[unused]).not.toHaveBeenCalled();
  });

  it('refuses another kind, a text for a file and a body that is no form', async () => {
    const fields = { token: TOKEN, person_id: ADULT, kind: 'visa', file };
    expect(await problemPaths(await upload(fields))).toEqual(['kind']);
    expect(await problemPaths(await upload({ ...fields, kind: 'passport', file: 'text' }))).toEqual(
      ['file'],
    );
    const json = siteRequest('/complete-profile/upload', { method: 'POST', body: {} });
    expect(await problemPaths(await uploadRoute(json, segment({})))).toEqual(['']);
  });

  it('refuses a link of another organization before it stores anything', async () => {
    seedLink({ bookings: { organization_id: OTHER_ORG_ID } });
    const response = await upload({ token: TOKEN, person_id: ADULT, kind: 'passport', file });
    expect(response.status).toBe(404);
    expect(mocks.uploadDraft).not.toHaveBeenCalled();
  });
});
