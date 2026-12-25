import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #773: removing a traveller of a converted registration from the hajj trip. The trip and the
// traveller are read as the signed-in organiser; only then does the service role call the removal
// function.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchOrganizerTrip: vi.fn(),
  fetchTripTraveller: vi.fn(),
  countRegistrationTravellers: vi.fn(),
  removeHajjPilgrimRpc: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-traveller-repository', () => ({
  fetchOrganizerTrip: mocks.fetchOrganizerTrip,
  fetchTripTraveller: mocks.fetchTripTraveller,
  countRegistrationTravellers: mocks.countRegistrationTravellers,
}));
vi.mock('@/lib/repositories/hajj-conversion-repository', () => ({
  removeHajjPilgrimRpc: mocks.removeHajjPilgrimRpc,
}));

const { GET, POST } =
  await import('@/app/api/organizer/hajj/trips/[tripId]/travellers/[pilgrimId]/route');

const TRIP = '11111111-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PILGRIM = '22222222-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const context = (tripId = TRIP) => ({ params: Promise.resolve({ tripId, pilgrimId: PILGRIM }) });

function request(body?: unknown): NextRequest {
  return new NextRequest(
    `https://platform.test/api/organizer/hajj/trips/${TRIP}/travellers/${PILGRIM}`,
    {
      method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: 'Bearer token' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'auth-1', organizationId: 'org-1' });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchOrganizerTrip.mockResolvedValue({ status: 'planned', end_date: '2099-06-01' });
  mocks.fetchTripTraveller.mockResolvedValue({ hajj_registration_id: 'reg-1' });
  mocks.countRegistrationTravellers.mockResolvedValue(1);
  mocks.removeHajjPilgrimRpc.mockResolvedValue({
    ok: true,
    data: { registration_id: 'reg-1', status: 'cancelled', remaining_travellers: 0 },
  });
});

describe('GET: what kind of traveller', () => {
  it('says that this is the last traveller of a hajj registration', async () => {
    const response = await GET(request(), context());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ hajjTraveller: true, lastTraveller: true });
    expect(mocks.fetchOrganizerTrip).toHaveBeenCalledWith(USER_CLIENT, {
      tripId: TRIP,
      organizationId: 'org-1',
    });
    expect(mocks.fetchTripTraveller).toHaveBeenCalledWith(USER_CLIENT, {
      tripId: TRIP,
      pilgrimId: PILGRIM,
    });
    expect(mocks.countRegistrationTravellers).toHaveBeenCalledWith(USER_CLIENT, {
      tripId: TRIP,
      registrationId: 'reg-1',
    });
  });

  it('says that others of the registration stay', async () => {
    mocks.countRegistrationTravellers.mockResolvedValue(2);

    expect(await (await GET(request(), context())).json()).toEqual({
      hajjTraveller: true,
      lastTraveller: false,
    });
  });

  it('leaves a pilgrim added by hand to the normal removal, also while the module is off', async () => {
    mocks.fetchTripTraveller.mockResolvedValue({ hajj_registration_id: null });
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    expect(await (await GET(request(), context())).json()).toEqual({
      hajjTraveller: false,
      lastTraveller: false,
    });
    expect(mocks.countRegistrationTravellers).not.toHaveBeenCalled();
  });

  it('answers 404 for a trip the organiser cannot read', async () => {
    mocks.fetchOrganizerTrip.mockResolvedValue(null);

    expect((await GET(request(), context())).status).toBe(404);
    expect(mocks.fetchTripTraveller).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that is no uuid', async () => {
    expect((await GET(request(), context('abc'))).status).toBe(404);
    expect(mocks.fetchOrganizerTrip).not.toHaveBeenCalled();
  });
});

describe('POST: remove', () => {
  it('removes with the reason after reading the trip as the organiser', async () => {
    const response = await POST(request({ reason: 'dropped_out' }), context());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'cancelled', remainingTravellers: 0 });
    expect(mocks.removeHajjPilgrimRpc).toHaveBeenCalledWith({
      tripId: TRIP,
      pilgrimId: PILGRIM,
      reason: 'dropped_out',
    });
    expect(mocks.fetchTripTraveller.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.removeHajjPilgrimRpc.mock.invocationCallOrder[0],
    );
  });

  it('removes without a reason', async () => {
    await POST(request({}), context());

    expect(mocks.removeHajjPilgrimRpc).toHaveBeenCalledWith(
      expect.objectContaining({ reason: null }),
    );
  });

  it.each([
    ['REASON_REQUIRED', 422],
    ['HAJJ_PILGRIM_NOT_FOUND', 404],
    ['HAJJ_MODULE_DISABLED', 409],
  ])('passes on %s with a sentence', async (code, status) => {
    mocks.removeHajjPilgrimRpc.mockResolvedValue({ ok: false, code, details: null });

    const response = await POST(request({}), context());
    const body = await response.json();

    expect(response.status).toBe(status);
    expect(body.code).toBe(code);
    expect(body.error).toEqual(expect.any(String));
  });

  it.each([
    [
      'the module is off',
      () => mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false),
      409,
      'HAJJ_MODULE_DISABLED',
    ],
    [
      'the trip is archived',
      () =>
        mocks.fetchOrganizerTrip.mockResolvedValue({ status: 'planned', end_date: '2000-01-01' }),
      409,
      'TRIP_ARCHIVED',
    ],
    [
      'the pilgrim came another way',
      () => mocks.fetchTripTraveller.mockResolvedValue(null),
      404,
      'HAJJ_PILGRIM_NOT_FOUND',
    ],
  ])('does not call the function when %s', async (_label, arrange, status, code) => {
    arrange();

    const response = await POST(request({}), context());

    expect(response.status).toBe(status);
    expect((await response.json()).code).toBe(code);
    expect(mocks.removeHajjPilgrimRpc).not.toHaveBeenCalled();
  });

  it('answers 404 for a trip the organiser cannot read', async () => {
    mocks.fetchOrganizerTrip.mockResolvedValue(null);

    expect((await POST(request({}), context())).status).toBe(404);
    expect(mocks.removeHajjPilgrimRpc).not.toHaveBeenCalled();
  });

  it('answers 422 for a reason it does not know', async () => {
    const response = await POST(request({ reason: 'other' }), context());

    expect(response.status).toBe(422);
    expect(mocks.removeHajjPilgrimRpc).not.toHaveBeenCalled();
  });
});
