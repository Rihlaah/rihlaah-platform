import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

// Card #817: the organizer pages may know the name of the company's app, and
// nothing else of `client_apps`.

const ORG = '11111111-1111-4111-8111-111111111111';
const assertOrgMembership = vi.fn();
const select = vi.fn();
let answer: { data: unknown; error: { message: string } | null };
const rpc = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc,
    from: (table: string) => ({
      select: (columns: string) => {
        select(table, columns);
        return { eq: () => ({ maybeSingle: async () => answer }) };
      },
    }),
  }),
}));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertOrgMembership: (...args: unknown[]) => assertOrgMembership(...args),
}));

const { GET } = await import('@/app/api/organizer/own-app/route');
const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');

async function get(organizationId = ORG) {
  const url = `https://preview.test/api/organizer/own-app?organizationId=${organizationId}`;
  const response = await GET(new NextRequest(url));
  return { status: response.status, json: await response.json() };
}

beforeEach(() => {
  vi.clearAllMocks();
  assertOrgMembership.mockResolvedValue({ authUserId: 'auth-1' });
  answer = { data: { client_app: { name: 'Demo Travel', status: 'active' } }, error: null };
  rpc.mockResolvedValue({ data: false, error: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GET /api/organizer/own-app', () => {
  it('returns only the name of the app', async () => {
    expect(await get()).toEqual({ status: 200, json: { appName: 'Demo Travel' } });
    expect(select).toHaveBeenCalledWith(
      'organizations',
      'client_app:client_apps!client_app_id(name, status)',
    );
  });

  it.each([{ client_app: null }, null])('returns null without an own app: %j', async (data) => {
    answer = { data, error: null };

    expect(await get()).toEqual({ status: 200, json: { appName: null } });
  });

  // White label is on only while the app is active: else its people use the Rihlaah app.
  it.each(['draft', 'disabled'])('returns null while the app is %s', async (status) => {
    answer = { data: { client_app: { name: 'Demo Travel', status } }, error: null };

    expect(await get()).toEqual({ status: 200, json: { appName: null } });
  });

  // Before the backend's switch, the people of a draft app do have logins of that app.
  it.each(['draft', 'disabled'])(
    'names a %s app while the backend has no switch',
    async (status) => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      answer = { data: { client_app: { name: 'Demo Travel', status } }, error: null };
      rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });

      expect(await get()).toEqual({ status: 200, json: { appName: 'Demo Travel' } });
    },
  );

  it('reads nothing for somebody of another organization', async () => {
    assertOrgMembership.mockRejectedValue(new OrgAccessError('Geen toegang', 403));

    expect((await get()).status).toBe(403);
    expect(select).not.toHaveBeenCalled();
  });

  it('answers 400 without an organization id', async () => {
    expect((await get('nope')).status).toBe(400);
    expect(assertOrgMembership).not.toHaveBeenCalled();
  });

  it('hides the database error', async () => {
    answer = { data: null, error: { message: 'secret detail' } };

    const { status, json } = await get();

    expect(status).toBe(500);
    expect(JSON.stringify(json)).not.toContain('secret detail');
  });
});
