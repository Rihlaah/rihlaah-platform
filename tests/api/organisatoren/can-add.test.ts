import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

interface DbUser {
  role: string[];
  login_app_id: string | null;
  organization_id: string;
}

let dbUser: DbUser | null = null;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/bearer', () => ({
  createBearerUserClient: () => ({}),
}));
let activeOrganizerCount = 0;
let subscriptionRows: Array<{ subscription_plans: { organizers: number; active_trips: number } }> =
  [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    auth: {
      getUser: async (token: string) =>
        token === 'valid-token'
          ? { data: { user: { id: 'auth-organizer-1' } }, error: null }
          : { data: { user: null }, error: { message: 'invalid token' } },
    },
    from: (table: string) => {
      if (table === 'users') {
        return {
          select: (columns: string) => {
            if (columns === '*') {
              // countActiveOrganizers
              return {
                eq: () => ({
                  contains: () => ({
                    eq: async () => ({ count: activeOrganizerCount, error: null }),
                  }),
                }),
              };
            }
            // fetchDbUser: select('role, organization_id')
            return {
              eq: () => ({
                single: async () =>
                  dbUser
                    ? { data: dbUser, error: null }
                    : { data: null, error: { message: 'no row' } },
              }),
            };
          },
        };
      }
      if (table === 'organization_subscriptions') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: subscriptionRows, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

function makeRequest(orgId: string, token = 'valid-token'): NextRequest {
  return new NextRequest(
    `https://preview.test/api/organisatoren/can-add?organization_id=${orgId}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
}

const ORG_ID = 'org-at-limit';

beforeEach(() => {
  dbUser = { role: ['organizer'], login_app_id: null, organization_id: ORG_ID };
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  activeOrganizerCount = 2;
  subscriptionRows = [{ subscription_plans: { organizers: 2, active_trips: 5 } }];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-ADMIN-03: GET /api/organisatoren/can-add limit guard', () => {
  it('returns canAdd: false with the current/max counts when the organizer limit is reached', async () => {
    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const res = await GET(makeRequest(ORG_ID));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.canAdd).toBe(false);
    expect(body.currentCount).toBe(2);
    expect(body.maxOrganizers).toBe(2);
    // NOTE (finding): the test-plan example expects a short machine-readable
    // `reason` like "organizer_limit_reached"; the real implementation puts
    // the full Dutch user-facing sentence in `reason` instead.
    expect(body.reason).toContain('maximum aantal organisatoren');
  });

  it('returns canAdd: true when the organisation is under its organizer limit', async () => {
    activeOrganizerCount = 1;

    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const res = await GET(makeRequest(ORG_ID));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.canAdd).toBe(true);
    expect(body.currentCount).toBe(1);
    expect(body.maxOrganizers).toBe(2);
  });

  it('returns 401 without an authorization token', async () => {
    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const req = new NextRequest(
      `https://preview.test/api/organisatoren/can-add?organization_id=${ORG_ID}`,
    );
    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  // Card #281: an admin without an org grant has no organizer identity at all.
  it.each([[['admin']], [['admin', 'organizer']]])(
    'returns 401 for a %j caller without a grant',
    async (role) => {
      actingContext = { kind: 'admin-no-grant' };
      dbUser = { role, login_app_id: null, organization_id: ORG_ID };
      const { GET } = await import('@/app/api/organisatoren/can-add/route');

      const res = await GET(makeRequest(ORG_ID));

      expect(res.status).toBe(401);
    },
  );

  it('answers for the org an admin acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'adm' };
    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const res = await GET(makeRequest(ORG_ID));

    expect(res.status).toBe(200);
  });

  it('returns 403 for an admin checking another organization', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'adm' };
    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const res = await GET(makeRequest('other-org'));

    expect(res.status).toBe(403);
  });

  it('returns 403 for an organizer checking another organization', async () => {
    const { GET } = await import('@/app/api/organisatoren/can-add/route');

    const res = await GET(makeRequest('other-org'));

    expect(res.status).toBe(403);
  });
});
