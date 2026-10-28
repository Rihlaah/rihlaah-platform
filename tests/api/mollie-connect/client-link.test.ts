import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MOLLIE_SCOPES } from '@/lib/services/mollie/mollie-connect-config';

import {
  CALLER,
  clearMollieEnv,
  fakeAdmin,
  fetchCalls,
  jsonResponse,
  MOLLIE_ORGANIZATION_ROW,
  organizerRequest,
  setMollieEnv,
  stubMollieFetch,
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

const CLIENT_LINKS_URL = 'https://api.mollie.com/v2/client-links';
const CLIENT_LINK_HREF = 'https://my.mollie.com/dashboard/client-link/cl_abc';

async function callRoute() {
  const { POST } = await import('@/app/api/organizer/mollie-connect/client-link/route');
  return POST(organizerRequest('client-link', 'POST'));
}

function stubClientLinks() {
  return stubMollieFetch({
    [`POST ${CLIENT_LINKS_URL}`]: () =>
      jsonResponse(201, { id: 'cl_abc', _links: { clientLink: { href: CLIENT_LINK_HREF } } }),
  });
}

beforeEach(() => {
  setMollieEnv();
  fakeAdmin.reset();
  authenticateOrganizerMock.mockResolvedValue(CALLER);
  fakeAdmin.respond('organizations', 'select', { data: MOLLIE_ORGANIZATION_ROW, error: null });
  fakeAdmin.respond('users', 'select', {
    data: { email: 'fatima@umrah.nl', first_name: 'Fatima', last_name: 'El Amrani' },
    error: null,
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  clearMollieEnv();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('POST /api/organizer/mollie-connect/client-link', () => {
  it('creates the Client Link with the organiser and company and the partner token', async () => {
    const fetchMock = stubClientLinks();

    const res = await callRoute();

    expect(res.status).toBe(200);
    const [url, init] = fetchCalls(fetchMock)[0];
    expect(url).toBe(CLIENT_LINKS_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access_partner');
    expect(JSON.parse(String(init.body))).toEqual({
      owner: {
        email: 'fatima@umrah.nl',
        givenName: 'Fatima',
        familyName: 'El Amrani',
        locale: 'nl_NL',
      },
      name: 'Umrah Travel BV',
      address: { country: 'NL' },
    });
    expect(fakeAdmin.opsOn('users', 'select')[0].filters).toEqual([['eq', 'id', 'user-1']]);
  });

  it('returns the link with client_id, state, scope and approval_prompt appended', async () => {
    stubClientLinks();

    const { url } = (await (await callRoute()).json()) as { url: string };

    const [insert] = fakeAdmin.opsOn('mollie_oauth_states', 'insert');
    expect(insert.payload).toMatchObject({
      organization_id: 'org-caller',
      created_by: 'auth-1',
      flow: 'client_link',
    });
    const parsed = new URL(url);
    expect(`${parsed.origin}${parsed.pathname}`).toBe(CLIENT_LINK_HREF);
    expect(parsed.searchParams.get('client_id')).toBe('app_client');
    expect(parsed.searchParams.get('state')).toBe((insert.payload as { state: string }).state);
    expect(parsed.searchParams.get('scope')).toBe(MOLLIE_SCOPES);
    expect(parsed.searchParams.get('approval_prompt')).toBe('force');
  });

  it('returns 500 without calling Mollie when the partner token is missing', async () => {
    delete process.env.MOLLIE_PARTNER_ACCESS_TOKEN;
    const fetchMock = stubClientLinks();

    const res = await callRoute();

    expect(res.status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeAdmin.ops).toHaveLength(0);
  });

  it('returns 403 when the organization is not on Mollie', async () => {
    fakeAdmin.respond('organizations', 'select', {
      data: { ...MOLLIE_ORGANIZATION_ROW, payment_processor: 'stripe' },
      error: null,
    });
    const fetchMock = stubClientLinks();

    const res = await callRoute();

    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 503 when Mollie is down', async () => {
    stubMollieFetch({ [`POST ${CLIENT_LINKS_URL}`]: () => jsonResponse(503, {}) });

    const res = await callRoute();

    expect(res.status).toBe(503);
  });

  it('answers 400 with a Dutch message when Mollie refuses the request, and logs the body', async () => {
    const body = { status: 422, title: 'Unprocessable Entity', detail: 'bad name', field: 'name' };
    stubMollieFetch({ [`POST ${CLIENT_LINKS_URL}`]: () => jsonResponse(422, body) });

    const res = await callRoute();

    expect(res.status).toBe(400);
    const answer = (await res.json()) as { code: string; error: string };
    expect(answer.error).toContain('Mollie kon het account niet aanmaken');
    expect(JSON.stringify(answer)).not.toContain('bad name');
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Mollie answered 422'),
      expect.stringContaining('bad name'),
    );
  });

  it('answers 409 with a Dutch message when Mollie rejects the partner token', async () => {
    stubMollieFetch({ [`POST ${CLIENT_LINKS_URL}`]: () => jsonResponse(401, {}) });

    const res = await callRoute();

    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toContain('niet mogelijk');
  });
});
