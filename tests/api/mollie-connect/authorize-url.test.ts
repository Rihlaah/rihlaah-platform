import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MOLLIE_SCOPES } from '@/lib/services/mollie/mollie-connect-config';

import {
  CALLER,
  clearMollieEnv,
  fakeAdmin,
  MOLLIE_ORGANIZATION_ROW,
  organizerRequest,
  setMollieEnv,
} from './fakes';

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizerMock(...args),
}));
vi.mock('@/lib/supabase/admin', async () => {
  const { fakeAdmin: admin } = await import('./fakes');
  return { getSupabaseAdmin: () => admin.admin };
});
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

async function callRoute(path = 'authorize-url', authorization?: string) {
  const { GET } = await import('@/app/api/organizer/mollie-connect/authorize-url/route');
  return GET(organizerRequest(path, 'GET', authorization));
}

beforeEach(() => {
  setMollieEnv();
  fakeAdmin.reset();
  authenticateOrganizerMock.mockResolvedValue(CALLER);
  fakeAdmin.respond('organizations', 'select', { data: MOLLIE_ORGANIZATION_ROW, error: null });
});

afterEach(() => {
  clearMollieEnv();
  vi.clearAllMocks();
});

describe('GET /api/organizer/mollie-connect/authorize-url', () => {
  it('returns 401 without a valid bearer token', async () => {
    const { OrganizerAuthError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizerMock.mockRejectedValue(new OrganizerAuthError('No token'));

    const res = await callRoute();

    expect(res.status).toBe(401);
    expect(fakeAdmin.ops).toHaveLength(0);
  });

  it('returns 403 for a caller without an organization', async () => {
    const { OrganizerForbiddenError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizerMock.mockRejectedValue(new OrganizerForbiddenError('No org'));

    expect((await callRoute()).status).toBe(403);
  });

  it('returns 403 when the organization is not on Mollie', async () => {
    fakeAdmin.respond('organizations', 'select', {
      data: { ...MOLLIE_ORGANIZATION_ROW, payment_processor: 'stripe' },
      error: null,
    });

    const res = await callRoute();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      code: 'MOLLIE_CONNECT_REFUSED',
      error: 'Mollie is niet actief voor deze organisatie',
    });
    expect(fakeAdmin.opsOn('mollie_oauth_states', 'insert')).toHaveLength(0);
  });

  it("stores the state on the caller's org, ignoring a forged org id in the query", async () => {
    const res = await callRoute('authorize-url?organization_id=org-attacker');

    expect(res.status).toBe(200);
    expect(authenticateOrganizerMock).toHaveBeenCalledWith('Bearer t', null, {
      refuseAmbiguousOrganization: true,
    });
    const [insert] = fakeAdmin.opsOn('mollie_oauth_states', 'insert');
    expect(insert.payload).toMatchObject({
      organization_id: 'org-caller',
      created_by: 'auth-1',
      flow: 'oauth',
    });
    expect(fakeAdmin.opsOn('organizations', 'select')[0].filters).toEqual([
      ['eq', 'id', 'org-caller'],
    ]);
  });

  it('returns the authorize URL with every OAuth parameter', async () => {
    const res = await callRoute();
    const { url } = (await res.json()) as { url: string };
    const [insert] = fakeAdmin.opsOn('mollie_oauth_states', 'insert');
    const parsed = new URL(url);

    expect(`${parsed.origin}${parsed.pathname}`).toBe('https://my.mollie.com/oauth2/authorize');
    expect(parsed.searchParams.get('client_id')).toBe('app_client');
    expect(parsed.searchParams.get('redirect_uri')).toBe(process.env.MOLLIE_REDIRECT_URI);
    expect(parsed.searchParams.get('state')).toBe((insert.payload as { state: string }).state);
    expect(parsed.searchParams.get('scope')).toBe(MOLLIE_SCOPES);
    expect(parsed.searchParams.get('approval_prompt')).toBe('force');
    expect(parsed.searchParams.get('response_type')).toBe('code');
  });

  it('returns a config error without touching the database when env is missing', async () => {
    delete process.env.MOLLIE_REDIRECT_URI;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await callRoute();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Server configuration error' });
    expect(fakeAdmin.ops).toHaveLength(0);
  });
});
