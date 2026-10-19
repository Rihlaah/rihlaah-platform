import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CALLER,
  clearMollieEnv,
  CONNECTED_ORGANIZATION_ROW,
  fakeAdmin,
  fetchCalls,
  jsonResponse,
  organizerRequest,
  setMollieEnv,
  stubMollieFetch,
} from './fakes';

const { clearCacheMock } = vi.hoisted(() => ({ clearCacheMock: vi.fn() }));

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizerMock(...args),
}));
vi.mock('@/lib/supabase/admin', async () => {
  const { fakeAdmin: admin } = await import('./fakes');
  return { getSupabaseAdmin: () => admin.admin };
});
const { sendAlertMock } = vi.hoisted(() => ({ sendAlertMock: vi.fn() }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: sendAlertMock }));
vi.mock('@/lib/services/payments/mollie/token', () => ({
  getMollieAccessToken: vi.fn(),
  clearMollieTokenCache: clearCacheMock,
}));

const TOKENS_URL = 'https://api.mollie.com/oauth2/tokens';

async function callRoute() {
  const { POST } = await import('@/app/api/organizer/mollie-connect/disconnect/route');
  return POST(organizerRequest('disconnect', 'POST'));
}

beforeEach(() => {
  setMollieEnv();
  fakeAdmin.reset();
  authenticateOrganizerMock.mockResolvedValue(CALLER);
  fakeAdmin.respond('organizations', 'select', { data: CONNECTED_ORGANIZATION_ROW, error: null });
  fakeAdmin.respondRpc('rpc_mollie_get_refresh_token', { data: 'refresh_1', error: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  clearMollieEnv();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('POST /api/organizer/mollie-connect/disconnect', () => {
  it('revokes the refresh token, then clears the connection', async () => {
    const fetchMock = stubMollieFetch({
      [`DELETE ${TOKENS_URL}`]: () => new Response(null, { status: 204 }),
    });

    const res = await callRoute();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connected: false, revoked: true });
    expect(sendAlertMock).not.toHaveBeenCalled();
    const [, init] = fetchCalls(fetchMock)[0];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('app_client:client_secret').toString('base64')}`,
    );
    expect(String(init.body)).toBe('token=refresh_1&token_type_hint=refresh_token');
    expect(fakeAdmin.rpc).toHaveBeenNthCalledWith(1, 'rpc_mollie_get_refresh_token', {
      p_org: 'org-caller',
    });
    expect(fakeAdmin.rpc).toHaveBeenNthCalledWith(2, 'rpc_mollie_disconnect', {
      p_org: 'org-caller',
      p_reason: 'organiser',
    });
    expect(clearCacheMock).toHaveBeenCalled();
  });

  it('still disconnects when Mollie no longer knows the token', async () => {
    stubMollieFetch({ [`DELETE ${TOKENS_URL}`]: () => jsonResponse(404, {}) });

    const res = await callRoute();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connected: false, revoked: false });
    expect(fakeAdmin.rpc).toHaveBeenCalledWith('rpc_mollie_disconnect', expect.anything());
  });

  it('raises a P2 alert without the token when the revoke is refused', async () => {
    stubMollieFetch({
      [`DELETE ${TOKENS_URL}`]: () =>
        jsonResponse(401, { error: 'invalid_client', error_description: 'Bad credentials' }),
    });

    await callRoute();

    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'P2',
        eventKey: 'mollie-connect.revoke-failed',
        organizationId: 'org-caller',
        context: { status: 401, error: 'invalid_client: Bad credentials' },
      }),
    );
    expect(JSON.stringify(sendAlertMock.mock.calls)).not.toContain('refresh_1');
  });

  it('skips the revoke when no refresh token is stored', async () => {
    fakeAdmin.respondRpc('rpc_mollie_get_refresh_token', { data: null, error: null });
    const fetchMock = stubMollieFetch({});

    const res = await callRoute();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connected: false, revoked: null });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeAdmin.rpc).toHaveBeenCalledWith('rpc_mollie_disconnect', expect.anything());
  });

  it('keeps the connection when Mollie is down', async () => {
    stubMollieFetch({ [`DELETE ${TOKENS_URL}`]: () => jsonResponse(503, {}) });

    const res = await callRoute();

    expect(res.status).toBe(503);
    expect(fakeAdmin.rpc).not.toHaveBeenCalledWith('rpc_mollie_disconnect', expect.anything());
  });

  it('returns 500 without leaking details when the disconnect RPC fails', async () => {
    stubMollieFetch({ [`DELETE ${TOKENS_URL}`]: () => new Response(null, { status: 204 }) });
    fakeAdmin.respondRpc('rpc_mollie_disconnect', { data: null, error: { message: 'secret' } });

    const res = await callRoute();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal server error' });
  });
});
