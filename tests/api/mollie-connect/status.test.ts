import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MollieDisconnectedError } from '@/lib/services/payments/types';

import {
  CALLER,
  clearMollieEnv,
  CONNECTED_ORGANIZATION_ROW,
  fakeAdmin,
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

const API = 'https://api.mollie.com';
const DASHBOARD_HREF = 'https://my.mollie.com/dashboard/org_123/onboarding';

async function callRoute() {
  const { GET } = await import('@/app/api/organizer/mollie-connect/status/route');
  return GET(organizerRequest('status'));
}

function stubAccountReads() {
  return stubMollieFetch({
    [`GET ${API}/v2/onboarding/me`]: () =>
      jsonResponse(200, {
        status: 'needs-data',
        canReceivePayments: false,
        _links: { dashboard: { href: DASHBOARD_HREF } },
      }),
    [`GET ${API}/v2/methods/all?profileId=pfl_main&testmode=true`]: () =>
      jsonResponse(200, { _embedded: { methods: [{ id: 'ideal', status: 'activated' }] } }),
  });
}

beforeEach(() => {
  setMollieEnv();
  fakeAdmin.reset();
  authenticateOrganizerMock.mockResolvedValue(CALLER);
  getAccessTokenMock.mockResolvedValue('access_org');
  fakeAdmin.respond('organizations', 'select', { data: CONNECTED_ORGANIZATION_ROW, error: null });
});

afterEach(() => {
  clearMollieEnv();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('GET /api/organizer/mollie-connect/status', () => {
  it('refreshes onboarding and methods from Mollie and persists them', async () => {
    const fetchMock = stubAccountReads();

    const res = await callRoute();

    expect(res.status).toBe(200);
    expect(getAccessTokenMock).toHaveBeenCalledWith('org-caller');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [update] = fakeAdmin.opsOn('organizations', 'update');
    expect(update.payload).toEqual({
      mollie_onboarding_status: 'needs-data',
      mollie_can_receive_payments: false,
      mollie_methods: { ideal: 'activated', bancontact: 'inactive', creditcard: 'inactive' },
    });
    expect(update.filters).toEqual([['eq', 'id', 'org-caller']]);
    expect(await res.json()).toEqual({
      connected: true,
      organizationName: 'Umrah Travel BV',
      organizationId: 'org_123',
      profileId: 'pfl_main',
      onboardingStatus: 'needs-data',
      canReceivePayments: false,
      methods: { ideal: 'activated', bancontact: 'inactive', creditcard: 'inactive' },
      connectedAt: '2026-10-16T09:00:00.000Z',
      disconnectedReason: null,
      dashboardUrl: DASHBOARD_HREF,
    });
  });

  it('reports a revoked connection without persisting anything', async () => {
    getAccessTokenMock.mockRejectedValue(new MollieDisconnectedError('invalid_grant'));
    const fetchMock = stubAccountReads();

    const res = await callRoute();

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      connected: false,
      disconnectedReason: 'invalid_grant',
      methods: {},
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeAdmin.opsOn('organizations', 'update')).toHaveLength(0);
  });

  it('returns the stored fields without calling Mollie when not connected', async () => {
    fakeAdmin.respond('organizations', 'select', {
      data: { ...MOLLIE_ORGANIZATION_ROW, mollie_disconnected_reason: 'organiser' },
      error: null,
    });
    const fetchMock = stubAccountReads();

    const body = await (await callRoute()).json();

    expect(body).toMatchObject({ connected: false, disconnectedReason: 'organiser' });
    expect(getAccessTokenMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the organization is not on Mollie', async () => {
    fakeAdmin.respond('organizations', 'select', {
      data: { ...CONNECTED_ORGANIZATION_ROW, payment_processor: 'stripe' },
      error: null,
    });

    expect((await callRoute()).status).toBe(403);
  });
});
