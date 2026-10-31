import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearMollieEnv,
  fakeAdmin,
  fetchCalls,
  jsonResponse,
  MOLLIE_ORGANIZATION_ROW,
  setMollieEnv,
  stubMollieFetch,
} from './fakes';

import type { MollieHandler } from './fakes';

const { cookieUser, sendAlertMock, clearCacheMock } = vi.hoisted(() => ({
  cookieUser: { id: 'auth-1' as string | null },
  sendAlertMock: vi.fn(),
  clearCacheMock: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', async () => {
  const { fakeAdmin: admin } = await import('./fakes');
  return { getSupabaseAdmin: () => admin.admin };
});
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: cookieUser.id ? { id: cookieUser.id } : null } }),
    },
  }),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: sendAlertMock }));
vi.mock('@/lib/services/payments/mollie/token', () => ({
  clearMollieTokenCache: clearCacheMock,
  getMollieAccessToken: vi.fn(),
}));

const API = 'https://api.mollie.com';
const DASHBOARD = 'https://preview.test/dashboard/organisator/mijn-organisatie';
const PROFILE = { id: 'pfl_main', mode: 'live', website: 'https://umrah-travel.nl' };

function callbackRequest(query: string): NextRequest {
  return new NextRequest(`https://preview.test/api/organizer/mollie-connect/callback?${query}`);
}

async function callRoute(query = 'code=code_1&state=state-1') {
  const { GET } = await import('@/app/api/organizer/mollie-connect/callback/route');
  return GET(callbackRequest(query));
}

function validState(createdBy = 'auth-1') {
  fakeAdmin.respond('mollie_oauth_states', 'update', {
    data: { organization_id: 'org-caller', created_by: createdBy, flow: 'oauth' },
    error: null,
  });
}

function mollieHandlers(overrides: Record<string, MollieHandler> = {}) {
  return stubMollieFetch({
    [`POST ${API}/oauth2/tokens`]: () =>
      jsonResponse(200, { access_token: 'access_1', refresh_token: 'refresh_1', expires_in: 3600 }),
    [`GET ${API}/v2/organizations/me`]: () =>
      jsonResponse(200, { id: 'org_123', name: 'Umrah Travel BV', email: 'a@b.nl' }),
    [`GET ${API}/v2/onboarding/me`]: () =>
      jsonResponse(200, { status: 'completed', canReceivePayments: true }),
    [`GET ${API}/v2/profiles`]: () => jsonResponse(200, { _embedded: { profiles: [PROFILE] } }),
    [`GET ${API}/v2/methods/all?profileId=pfl_main&testmode=true`]: () =>
      jsonResponse(200, {
        _embedded: {
          methods: [
            { id: 'ideal', status: 'activated' },
            { id: 'creditcard', status: 'pending-review' },
          ],
        },
      }),
    ...overrides,
  });
}

beforeEach(() => {
  setMollieEnv();
  delete process.env.NEXT_PUBLIC_APP_URL;
  fakeAdmin.reset();
  cookieUser.id = 'auth-1';
  fakeAdmin.respond('organizations', 'select', { data: MOLLIE_ORGANIZATION_ROW, error: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  clearMollieEnv();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('GET /api/organizer/mollie-connect/callback', () => {
  it('connects the account and redirects with mollie=connected', async () => {
    validState();
    const fetchMock = mollieHandlers();

    const res = await callRoute();

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=connected`);
    const [tokenUrl, tokenInit] = fetchCalls(fetchMock)[0];
    expect(tokenUrl).toBe(`${API}/oauth2/tokens`);
    expect((tokenInit.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('app_client:client_secret').toString('base64')}`,
    );
    expect(String(tokenInit.body)).toBe(
      `grant_type=authorization_code&code=code_1&redirect_uri=${encodeURIComponent(
        'https://app.test/api/organizer/mollie-connect/callback',
      )}`,
    );
    expect(fakeAdmin.rpc).toHaveBeenCalledWith('rpc_mollie_store_connection', {
      p_org: 'org-caller',
      p_refresh_token: 'refresh_1',
      p_org_id: 'org_123',
      p_org_name: 'Umrah Travel BV',
      p_profile_id: 'pfl_main',
      p_onboarding: 'completed',
      p_can_receive: true,
    });
    const [methodsUpdate] = fakeAdmin.opsOn('organizations', 'update');
    expect(methodsUpdate.payload).toEqual({
      mollie_methods: { ideal: 'activated', bancontact: 'inactive', creditcard: 'pending-review' },
    });
    expect(methodsUpdate.filters).toEqual([['eq', 'id', 'org-caller']]);
    expect(clearCacheMock).toHaveBeenCalled();
  });

  it('consumes the state in one conditional update', async () => {
    validState();
    mollieHandlers();

    await callRoute();

    const [consume] = fakeAdmin.opsOn('mollie_oauth_states', 'update');
    expect(consume.filters).toEqual([
      ['eq', 'state', 'state-1'],
      ['is', 'consumed_at', null],
      ['gt', 'expires_at', expect.any(String)],
    ]);
  });

  it('redirects with reason=state for an expired, consumed or unknown state', async () => {
    const fetchMock = mollieHandlers();

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=state`);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendAlertMock).toHaveBeenCalledWith(expect.objectContaining({ severity: 'P2' }));
  });

  it('redirects with reason=state when no state is given', async () => {
    const fetchMock = mollieHandlers();

    const res = await callRoute('code=code_1');

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=state`);
    expect(fakeAdmin.ops).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects with reason=user when another user started the flow', async () => {
    validState('auth-other');
    const fetchMock = mollieHandlers();

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=user`);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects with reason=user without a cookie session', async () => {
    validState();
    cookieUser.id = null;
    const fetchMock = mollieHandlers();

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=user`);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redirects with reason=denied when the organiser declined, without alerting', async () => {
    const fetchMock = mollieHandlers();

    const res = await callRoute('error=access_denied&state=state-1');

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=denied`);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendAlertMock).not.toHaveBeenCalled();
  });

  it('redirects with reason=exchange when Mollie rejects the code', async () => {
    validState();
    mollieHandlers({
      [`POST ${API}/oauth2/tokens`]: () => jsonResponse(400, { error: 'invalid_grant' }),
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=exchange`);
    expect(fakeAdmin.rpc).not.toHaveBeenCalled();
    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'P2',
        eventKey: 'api.organizer.mollie-connect.callback.failed',
      }),
    );
  });

  it('picks the profile whose website matches the org and alerts on no match', async () => {
    validState();
    const other = { id: 'pfl_other', mode: 'live', website: 'https://elsewhere.nl' };
    mollieHandlers({
      [`GET ${API}/v2/profiles`]: () =>
        jsonResponse(200, { _embedded: { profiles: [other, PROFILE] } }),
    });

    await callRoute();

    expect(fakeAdmin.rpc).toHaveBeenCalledWith(
      'rpc_mollie_store_connection',
      expect.objectContaining({ p_profile_id: 'pfl_main' }),
    );
    expect(sendAlertMock).not.toHaveBeenCalled();
  });

  it('falls back to the first live profile with a P3 alert', async () => {
    validState();
    const test = { id: 'pfl_test', mode: 'test', website: 'https://a.nl' };
    const live = { id: 'pfl_main', mode: 'live', website: 'https://b.nl' };
    mollieHandlers({
      [`GET ${API}/v2/profiles`]: () =>
        jsonResponse(200, { _embedded: { profiles: [test, live] } }),
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=connected`);
    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'P3',
        eventKey: 'api.organizer.mollie-connect.callback.profile-ambiguous',
      }),
    );
  });

  it('redirects with reason=no_profile when the account has no profile and no contact', async () => {
    validState();
    fakeAdmin.respond('organizations', 'select', {
      data: {
        ...MOLLIE_ORGANIZATION_ROW,
        contact_email: null,
        email: null,
        contact_mobile: null,
        mobile: null,
        phone: null,
      },
      error: null,
    });
    mollieHandlers({
      [`GET ${API}/v2/profiles`]: () => jsonResponse(200, { _embedded: { profiles: [] } }),
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=no_profile`);
    expect(fakeAdmin.rpc).not.toHaveBeenCalled();
  });

  it('creates a profile when the account has none', async () => {
    validState();
    fakeAdmin.respond('organizations', 'select', {
      data: { ...MOLLIE_ORGANIZATION_ROW, contact_email: 'a@b.nl', contact_mobile: '+31612345678' },
      error: null,
    });
    mollieHandlers({
      [`GET ${API}/v2/profiles`]: () => jsonResponse(200, { _embedded: { profiles: [] } }),
      [`POST ${API}/v2/profiles`]: () => jsonResponse(201, { id: 'pfl_main' }),
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=connected`);
  });

  it('redirects with reason=store when the RPC fails', async () => {
    validState();
    mollieHandlers();
    fakeAdmin.respondRpc('rpc_mollie_store_connection', {
      data: null,
      error: { message: 'vault down' },
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=store`);
  });

  it('redirects with reason=processor when the org left Mollie meanwhile', async () => {
    validState();
    mollieHandlers();
    fakeAdmin.respond('organizations', 'select', {
      data: { ...MOLLIE_ORGANIZATION_ROW, payment_processor: 'stripe' },
      error: null,
    });

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?mollie=error&reason=processor`);
    expect(fakeAdmin.rpc).not.toHaveBeenCalled();
  });

  it('uses NEXT_PUBLIC_APP_URL as the redirect base when set', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.rihlaah.com';

    const res = await callRoute();

    expect(res.headers.get('location')).toBe(
      'https://app.rihlaah.com/dashboard/organisator/mijn-organisatie?mollie=error&reason=state',
    );
    delete process.env.NEXT_PUBLIC_APP_URL;
  });
});
