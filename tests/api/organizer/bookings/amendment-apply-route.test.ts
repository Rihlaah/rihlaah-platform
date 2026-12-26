import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const authenticateOrganizer = vi.fn();
const priceAmendmentForBooking = vi.fn();
const fetchBookingBalance = vi.fn();
const provisionPilgrimLogin = vi.fn();
const ensurePublicUser = vi.fn();
const buildAmendmentPayload = vi.fn();
const insert = vi.fn();
const from = vi.fn();
const sendAlert = vi.fn();
const fetchMock = vi.fn();

const requestAppAccessRunSafely = vi.fn();
vi.mock('@/lib/services/app-access/app-access-run', () => ({
  requestAppAccessRunSafely: (scope: unknown) => requestAppAccessRunSafely(scope),
}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizer(...args),
}));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: (...args: unknown[]) => fetchBookingBalance(...args),
}));
vi.mock('@/lib/services/booking/amendment/amendment-preview', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  priceAmendmentForBooking: (...args: unknown[]) => priceAmendmentForBooking(...args),
}));
vi.mock('@/lib/services/booking/amendment/amendment-payload', () => ({
  buildAmendmentPayload: (...args: unknown[]) => buildAmendmentPayload(...args),
}));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  provisionPilgrimLogin: (...args: unknown[]) => provisionPilgrimLogin(...args),
  ensurePublicUser: (...args: unknown[]) => ensurePublicUser(...args),
}));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: async () => 'nl',
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from }) }));
vi.mock('@/lib/monitoring/alert', () => ({
  sendAlert: (...args: unknown[]) => sendAlert(...args),
}));

const BOOKING_ID = '00000000-0000-4000-8000-000000000004';
const ORG_ID = '00000000-0000-4000-8000-000000000003';
const USER_ID = '00000000-0000-4000-8000-000000000009';
const PILGRIM_ID = '00000000-0000-4000-8000-000000000011';
const AUTH = { authorization: 'Bearer token', 'x-organization-id': ORG_ID };
const SECRET = 'shared-admin-secret';
const SUPABASE_URL = 'https://project.supabase.test';

const PAYLOAD = { amendment_id: 'payload', amounts: { total_amount: 5240 } };

/** A pricing whose total is 5.240; the balance decides the credit. */
function pricing(overrides: Record<string, unknown> = {}) {
  return {
    bookingId: BOOKING_ID,
    expectedVersion: 7,
    oldTrip: { id: 't1', name: 'Hajj', start_date: '2027-06-01' },
    newTrip: null,
    lines: [],
    discount: { oldAmount: 0, amount: 0 },
    oldTotal: 5000,
    existingFeesAmount: 0,
    depositAmount: null,
    roomTypeSuggestions: [],
    warnings: [],
    errors: [],
    request: { discount: { action: 'keep' } },
    amounts: { grossAmount: 5240 },
    ...overrides,
  };
}

function setPricing(newTotal: number, netPaid: number, overrides: Record<string, unknown> = {}) {
  priceAmendmentForBooking.mockResolvedValue(pricing(overrides));
  fetchBookingBalance.mockResolvedValue({ net_paid: netPaid });
  mockedTotal = newTotal;
}
let mockedTotal = 0;

vi.mock('@/lib/services/booking/amendment/amendment-pricer', () => ({
  amendmentNewTotal: () => mockedTotal,
}));

function request(overrides: Record<string, unknown> = {}) {
  return { expected_version: 7, expected_total: 5240, ...overrides };
}

async function callRoute(body: unknown, headers: Record<string, string> = AUTH) {
  const { POST } = await import('@/app/api/organizer/bookings/[bookingId]/amendments/route');
  const req = new NextRequest(
    `https://platform.test/api/organizer/bookings/${BOOKING_ID}/amendments`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
  );
  return POST(req, { params: Promise.resolve({ bookingId: BOOKING_ID }) });
}

function backendReplies(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('POST /api/organizer/bookings/[bookingId]/amendments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('ADMIN_SECRET', SECRET);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
    vi.stubGlobal('fetch', fetchMock);
    authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID, userId: USER_ID });
    setPricing(5240, 945);
    provisionPilgrimLogin.mockImplementation(async (email: string) => ({
      authUserId: `auth-${email}`,
      appId: 'rihlaah',
    }));
    ensurePublicUser.mockResolvedValue(undefined);
    buildAmendmentPayload.mockReturnValue(PAYLOAD);
    insert.mockResolvedValue({ error: null });
    from.mockReturnValue({ insert });
    backendReplies(200, { success: true, balance: 4295 });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  describe('request and auth', () => {
    it('answers 400 for an invalid body before authenticating', async () => {
      const res = await callRoute({ add: 'nope' });
      expect(res.status).toBe(400);
      expect(authenticateOrganizer).not.toHaveBeenCalled();
    });

    it('requires expected_total', async () => {
      const res = await callRoute({ expected_version: 7 });
      expect(res.status).toBe(400);
    });

    it('answers 401 and 403 from the organizer guard without side effects', async () => {
      const { OrganizerAuthError, OrganizerForbiddenError } =
        await import('@/lib/services/organizer/organizer-service-errors');
      authenticateOrganizer.mockRejectedValueOnce(new OrganizerAuthError('no token'));
      expect((await callRoute(request())).status).toBe(401);
      authenticateOrganizer.mockRejectedValueOnce(new OrganizerForbiddenError('denied'));
      expect((await callRoute(request(), AUTH)).status).toBe(403);
      expect(insert).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('pricing checks', () => {
    it('answers 422 with the codes when the preview has errors', async () => {
      setPricing(5240, 945, { errors: [{ code: 'NO_CHANGES' }] });
      const res = await callRoute(request());
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.code).toBe('AMENDMENT_INVALID');
      expect(body.errors).toEqual([{ code: 'NO_CHANGES' }]);
      expect(insert).not.toHaveBeenCalled();
    });

    it('answers 409 PRICE_CHANGED when the total moved by more than a cent', async () => {
      const res = await callRoute(request({ expected_total: 5239.5 }));
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe('PRICE_CHANGED');
      expect(insert).not.toHaveBeenCalled();
    });

    it('accepts a difference of one cent', async () => {
      const res = await callRoute(request({ expected_total: 5240.01 }));
      expect(res.status).toBe(200);
    });
  });

  describe('credit choice', () => {
    beforeEach(() => setPricing(1000, 3000));

    const valid = (type: string, online: number, cash: number, retained: number) => ({
      expected_total: 1000,
      credit_choice: {
        type,
        online_amount: online,
        cash_amount: cash,
        retained_amount: retained,
      },
    });

    it.each([
      ['full', 1500, 500, 0],
      ['partial', 1000, 500, 500],
      ['none', 0, 0, 2000],
      ['keep', 0, 0, 0],
    ])('accepts a valid %s choice', async (type, online, cash, retained) => {
      const res = await callRoute(request(valid(type, online, cash, retained)));
      expect(res.status).toBe(200);
      expect(buildAmendmentPayload).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ retainedAmount: retained }),
      );
    });

    it.each([
      ['full', 1500, 400, 0],
      ['full', 1500, 400, 100],
      ['partial', 1000, 500, 400],
      ['none', 100, 0, 1900],
      ['none', 0, 0, 1900],
      ['keep', 0, 0, 10],
    ])('refuses an invalid %s choice', async (type, online, cash, retained) => {
      const res = await callRoute(request(valid(type, online, cash, retained)));
      expect(res.status).toBe(422);
      expect((await res.json()).code).toBe('AMOUNTS_MUST_EQUAL_CREDIT');
      expect(insert).not.toHaveBeenCalled();
    });

    it('requires a choice when there is a credit', async () => {
      const res = await callRoute(request({ expected_total: 1000 }));
      expect(res.status).toBe(422);
    });

    it('refuses amounts when there is no credit', async () => {
      setPricing(5240, 945);
      const res = await callRoute(request({ ...valid('full', 10, 0, 0), expected_total: 5240 }));
      expect(res.status).toBe(422);
    });
  });

  describe('logins and audit row', () => {
    const added = (email: string | null) => ({
      client_ref: 'n1',
      first_name: 'Ilyas',
      last_name: 'Bakkali',
      gender: 'male',
      date_of_birth: '1990-01-01',
      person_type_label: 'Volwassenen',
      email,
    });

    it('creates logins only for persons with an email and passes them to the payload', async () => {
      const res = await callRoute(
        request({
          add: [added('ilyas@example.test'), { ...added(null), client_ref: 'n2' }],
          replace: [
            {
              booking_pilgrim_id: PILGRIM_ID,
              first_name: 'Sara',
              last_name: 'Amrani',
              gender: 'female',
              date_of_birth: '1992-02-02',
              email: 'sara@example.test',
            },
          ],
        }),
      );
      expect(res.status).toBe(200);
      expect(provisionPilgrimLogin).toHaveBeenCalledTimes(2);
      expect(provisionPilgrimLogin).toHaveBeenCalledWith('ilyas@example.test', ORG_ID);
      expect(ensurePublicUser).toHaveBeenCalledWith({
        login: { authUserId: 'auth-ilyas@example.test', appId: 'rihlaah' },
        organizationId: ORG_ID,
        email: 'ilyas@example.test',
        firstName: 'Ilyas',
        lastName: 'Bakkali',
      });
      expect(buildAmendmentPayload).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          authUserIds: {
            n1: 'auth-ilyas@example.test',
            [PILGRIM_ID]: 'auth-sara@example.test',
          },
        }),
      );
    });

    it('answers a generic 500 without the email when a login fails', async () => {
      provisionPilgrimLogin.mockRejectedValue(
        new Error('Failed to provision the login for ilyas@example.test'),
      );
      const res = await callRoute(request({ add: [added('ilyas@example.test')] }));
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('ilyas@example.test');
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('example.test');
      expect(insert).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(sendAlert).toHaveBeenCalled();
    });

    it('inserts the applying row before the edge call', async () => {
      await callRoute(request());
      expect(from).toHaveBeenCalledWith('booking_amendments');
      const row = insert.mock.calls[0][0];
      expect(row).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        booking_id: BOOKING_ID,
        organization_id: ORG_ID,
        status: 'applying',
        changes: expect.objectContaining({ expected_version: 7, expected_total: 5240 }),
        old_total: 5000,
        new_total: 5240,
        credit_choice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
        send_payment_link: false,
        created_by_auth_user_id: USER_ID,
      });
      expect(buildAmendmentPayload).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ amendmentId: row.id, actorAuthUserId: USER_ID }),
      );
      expect(insert.mock.invocationCallOrder[0]).toBeLessThan(
        fetchMock.mock.invocationCallOrder[0],
      );
    });

    it('answers 500 and does not call the backend when the insert fails', async () => {
      insert.mockResolvedValue({ error: { code: '42501', message: 'secret detail' } });
      const res = await callRoute(request());
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('secret detail');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('backend call', () => {
    it('posts the payload with the admin secret to booking-amend', async () => {
      const res = await callRoute(request({ send_payment_link: true }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ success: true, balance: 4295 });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toContain(`${SUPABASE_URL}/functions/v1/booking-amend`);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        'Content-Type': 'application/json',
        'x-admin-secret': SECRET,
        'x-app-locale': 'nl',
      });
      expect(JSON.parse(init.body)).toEqual({
        amendment: PAYLOAD,
        credit_choice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
        send_payment_link: true,
      });
    });

    it('runs the access rule for the booking once it was changed (card #826)', async () => {
      const res = await callRoute(request());

      expect(res.status).toBe(200);
      expect(requestAppAccessRunSafely.mock.calls).toEqual([[{ bookingId: BOOKING_ID }]]);
    });

    it('runs no access rule when the change was refused', async () => {
      backendReplies(409, { code: 'EDIT_CONFLICT', error: 'x' });

      await callRoute(request());

      expect(requestAppAccessRunSafely).not.toHaveBeenCalled();
    });

    it('passes a { code, error } refusal through with its status', async () => {
      backendReplies(409, {
        code: 'AMENDMENT_IN_PROGRESS',
        error: 'Deze boeking wordt gewijzigd.',
      });
      const res = await callRoute(request());
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        code: 'AMENDMENT_IN_PROGRESS',
        error: 'Deze boeking wordt gewijzigd.',
      });
    });

    it('answers 502 with generic copy when the backend is unreachable', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed https://project.supabase.test'));
      const res = await callRoute(request());
      expect(res.status).toBe(502);
      const text = JSON.stringify(await res.json());
      expect(text).not.toContain('supabase.test');
      expect(text).toContain('wijziging');
    });

    it('answers 502 when the backend answers something that is not JSON', async () => {
      fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }));
      expect((await callRoute(request())).status).toBe(502);
    });

    it('answers 500 without side effects when ADMIN_SECRET is missing', async () => {
      vi.stubEnv('ADMIN_SECRET', '');
      const res = await callRoute(request({ add: [] }));
      expect(res.status).toBe(500);
      expect((await res.json()).error).toBe('Server configuration error');
      expect(priceAmendmentForBooking).not.toHaveBeenCalled();
      expect(provisionPilgrimLogin).not.toHaveBeenCalled();
      expect(insert).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe('POST …/amendments for a company with a disabled app (card #819)', () => {
  it('answers APP_DISABLED with the reason and changes nothing', async () => {
    const { AppDisabledError } = await import('@/lib/auth/app-disabled');
    vi.clearAllMocks();
    vi.stubEnv('ADMIN_SECRET', SECRET);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
    vi.stubGlobal('fetch', fetchMock);
    authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID, userId: USER_ID });
    setPricing(5240, 945);
    provisionPilgrimLogin.mockRejectedValue(new AppDisabledError());
    const person = {
      client_ref: 'n1',
      first_name: 'Ilyas',
      last_name: 'Bakkali',
      gender: 'male',
      date_of_birth: '1990-01-01',
      person_type_label: 'Volwassenen',
      email: 'ilyas@example.test',
    };

    const res = await callRoute(request({ add: [person] }));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'APP_DISABLED',
      error: 'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
    });
    expect(insert).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
