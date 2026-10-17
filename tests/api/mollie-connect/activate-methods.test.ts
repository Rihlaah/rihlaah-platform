import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CALLER,
  clearMollieEnv,
  CONNECTED_ORGANIZATION_ROW,
  fakeAdmin,
  fetchCalls,
  jsonResponse,
  MOLLIE_ORGANIZATION_ROW,
  organizerRequest,
  setMollieEnv,
  stubMollieFetch,
} from './fakes';

const { getAccessTokenMock } = vi.hoisted(() => ({ getAccessTokenMock: vi.fn() }));

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizerMock(...args),
}));
vi.mock('@/lib/supabase/admin', async () => {
  const { fakeAdmin: admin } = await import('./fakes');
  return { getSupabaseAdmin: () => admin.admin };
});
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/payments/mollie/token', () => ({
  getMollieAccessToken: getAccessTokenMock,
  clearMollieTokenCache: vi.fn(),
}));

const PROFILE_URL = 'https://api.mollie.com/v2/profiles/pfl_main';

async function callRoute() {
  const { POST } = await import('@/app/api/organizer/mollie-connect/activate-methods/route');
  return POST(organizerRequest('activate-methods', 'POST'));
}

function stubActivation() {
  return stubMollieFetch({
    [`POST ${PROFILE_URL}/methods/ideal`]: () => jsonResponse(201, { id: 'ideal' }),
    [`POST ${PROFILE_URL}/methods/bancontact`]: () =>
      jsonResponse(422, { status: 422, detail: 'The payment method is already enabled' }),
    [`POST ${PROFILE_URL}/methods/creditcard`]: () => jsonResponse(201, { id: 'creditcard' }),
    ['GET https://api.mollie.com/v2/onboarding/me']: () =>
      jsonResponse(200, { status: 'completed', canReceivePayments: true }),
    [`GET https://api.mollie.com/v2/methods/all?profileId=pfl_main&testmode=true`]: () =>
      jsonResponse(200, {
        _embedded: {
          methods: [
            { id: 'ideal', status: 'activated' },
            { id: 'bancontact', status: 'activated' },
            { id: 'creditcard', status: 'pending-review' },
          ],
        },
      }),
  });
}

beforeEach(() => {
  setMollieEnv();
  fakeAdmin.reset();
  authenticateOrganizerMock.mockResolvedValue(CALLER);
  getAccessTokenMock.mockResolvedValue('access_org');
  fakeAdmin.respond('organizations', 'select', { data: CONNECTED_ORGANIZATION_ROW, error: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  clearMollieEnv();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('POST /api/organizer/mollie-connect/activate-methods', () => {
  it('enables the three pilot methods, tolerating an already-active one', async () => {
    const fetchMock = stubActivation();

    const res = await callRoute();

    expect(res.status).toBe(200);
    const posts = fetchCalls(fetchMock).filter(([, init]) => init.method === 'POST');
    expect(posts.map(([url]) => url)).toEqual([
      `${PROFILE_URL}/methods/ideal`,
      `${PROFILE_URL}/methods/bancontact`,
      `${PROFILE_URL}/methods/creditcard`,
    ]);
    expect(posts.every(([, init]) => init.body === undefined)).toBe(true);
    expect(await res.json()).toEqual({
      methods: { ideal: 'activated', bancontact: 'activated', creditcard: 'pending-review' },
    });
  });

  it('persists the refreshed statuses', async () => {
    stubActivation();

    await callRoute();

    const [update] = fakeAdmin.opsOn('organizations', 'update');
    expect(update.payload).toEqual({
      mollie_onboarding_status: 'completed',
      mollie_can_receive_payments: true,
      mollie_methods: { ideal: 'activated', bancontact: 'activated', creditcard: 'pending-review' },
    });
  });

  it('returns 409 when Mollie is not connected yet', async () => {
    fakeAdmin.respond('organizations', 'select', { data: MOLLIE_ORGANIZATION_ROW, error: null });
    const fetchMock = stubActivation();

    const res = await callRoute();

    expect(res.status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 503 when Mollie is down', async () => {
    stubMollieFetch({ [`POST ${PROFILE_URL}/methods/ideal`]: () => jsonResponse(503, {}) });

    expect((await callRoute()).status).toBe(503);
  });
});
