import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';

interface SupabaseResponse {
  data?: unknown;
  count?: number | null;
  error: unknown;
  /** Answer for `.single()` / `.maybeSingle()` when it differs from the awaited chain (an insert after a select). */
  single?: SupabaseResponse;
}

const adminResponses: Record<string, SupabaseResponse> = {};
// The trip limit counts by date-derived status (card #264): an archived trip is one whose end date has passed.
const ACTIVE_TRIP = { start_date: '2999-01-01', end_date: '2999-01-15' };
const ARCHIVED_TRIP = { start_date: '2000-01-01', end_date: '2000-01-15' };
const browserResponses: Record<string, SupabaseResponse> = {};
let anonGetUserResponse: { data: { user: { id: string } | null }; error: unknown } = {
  data: { user: null },
  error: null,
};

function singleResponse(response: SupabaseResponse): SupabaseResponse {
  return response.single ?? response;
}

function createQueryChain(getResponse: () => SupabaseResponse) {
  const chain: Record<string, unknown> = {};
  const fluentMethods = [
    'select',
    'eq',
    'in',
    'order',
    'limit',
    'insert',
    'update',
    'delete',
    'gte',
    'lte',
    'not',
    'contains',
    'or',
    'is',
    'neq',
  ];
  for (const method of fluentMethods) {
    chain[method] = vi.fn(() => chain);
  }
  chain.single = vi.fn(() => Promise.resolve(singleResponse(getResponse())));
  chain.maybeSingle = vi.fn(() => Promise.resolve(singleResponse(getResponse())));
  chain.then = (
    resolve: (value: SupabaseResponse) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(getResponse()).then(resolve, reject);
  return chain;
}

function createMockSupabase(responses: Record<string, SupabaseResponse>) {
  return {
    from: vi.fn((table: string) =>
      createQueryChain(() => responses[table] ?? { data: null, error: null }),
    ),
  };
}

const adminClient = createMockSupabase(adminResponses);
const browserClient = createMockSupabase(browserResponses);
const anonClient = {
  auth: {
    getUser: vi.fn(() => Promise.resolve(anonGetUserResponse)),
  },
};

// Card #703: the answer follows the language of the request; these cases run in Dutch.
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: vi.fn(async () => 'nl'),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => adminClient,
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: browserClient,
}));

// The account-wide platform access check (card #279) is covered in
// tests/unit/lib/auth; here every caller's account passes it.
vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: async () => true,
}));

// Admin org grants (card #281) are covered in tests/unit/trip-auth-guard.test.ts;
// here every caller resolves as a normal organizer account.
vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => ({ kind: 'organizer', roles: ['organizer'] }),
}));

const sendAlertMock = vi.fn(() => Promise.resolve());
vi.mock('@/lib/monitoring/alert', () => ({
  sendAlert: (...args: unknown[]) => sendAlertMock(...(args as [])),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => anonClient,
}));

const { POST } = await import('@/app/api/trips/route');

const ORG_ALPHA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const ORG_BETA = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const AUTH_USER_ID = 'auth-user-uuid';
const DB_USER_ID = 'db-user-uuid';

function buildValidBody(organizationId: string) {
  return {
    organizationId,
    formData: {
      trip_name: 'Test Trip',
      trip_code: 'UMR20260101AB',
      day_count: 14,
      status: 'planned',
      start_date: '2999-08-01',
      end_date: '2999-08-14',
    },
  };
}

function buildPostRequest(body: unknown, authHeader = 'Bearer test-token') {
  return new NextRequest('http://localhost:3000/api/trips', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(body),
  });
}

function clearResponses(responses: Record<string, SupabaseResponse>) {
  for (const key of Object.keys(responses)) {
    delete responses[key];
  }
}

beforeEach(() => {
  clearResponses(adminResponses);
  clearResponses(browserResponses);
  anonGetUserResponse = { data: { user: null }, error: null };
});

describe('POST /api/trips — 403 responses always carry an `error` field', () => {
  it('returns 403 with `error` when the authenticated user lacks the organizer role', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['guide'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(403);
    expect(body.error).toBe('Unauthorized - Organizer access required');
  });

  it('returns 403 with `error` when an organizer posts a different organization id', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };

    const response = await POST(buildPostRequest(buildValidBody(ORG_BETA)));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(403);
    expect(body.error).toBe('Forbidden - Cannot create trips for other organizations');
  });

  it('returns 403 with `error` when the organization has no active subscription', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = { count: 0, data: null, error: null };
    adminResponses.organization_subscriptions = { data: [], error: null };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as {
      error?: string;
      code?: string;
      message?: string;
    };

    expect(response.status).toBe(403);
    expect(body.error).toBe(
      'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    );
    expect(body.code).toBe('TRIP_LIMIT_REACHED');
    expect(body.message).toBe(
      'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    );
  });

  it('returns 403 with `error` when the active-trips limit is reached', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = { data: Array(5).fill(ACTIVE_TRIP), error: null };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: 5 },
        },
      ],
      error: null,
    };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as {
      error?: string;
      code?: string;
      maxActieveReizen?: number;
    };

    expect(response.status).toBe(403);
    expect(body.code).toBe('TRIP_LIMIT_REACHED');
    expect(body.maxActieveReizen).toBe(5);
    expect(typeof body.error).toBe('string');
    expect(body.error).toMatch(/maximum/i);
  });
});

describe('POST /api/trips — happy path', () => {
  it('returns 201 with the created trip when role, org, and subscription all pass', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = {
      data: [],
      single: {
        data: { id: 'trip-1', trip_name: 'Test Trip', organization_id: ORG_ALPHA },
        error: null,
      },
      error: null,
    };
    adminResponses.trip_settings = {
      data: {
        max_group_size: 15,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: -1 },
        },
      ],
      error: null,
    };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { trip?: { id?: string } };

    expect(response.status).toBe(201);
    expect(body.trip?.id).toBe('trip-1');
  });

  it('returns 201 when only archived trips push the total past the active-trips limit', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = {
      data: [ACTIVE_TRIP, ACTIVE_TRIP, ARCHIVED_TRIP, ARCHIVED_TRIP, ARCHIVED_TRIP],
      single: {
        data: { id: 'trip-1', trip_name: 'Test Trip', organization_id: ORG_ALPHA },
        error: null,
      },
      error: null,
    };
    adminResponses.trip_settings = {
      data: {
        max_group_size: 15,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: 5 },
        },
      ],
      error: null,
    };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { trip?: { id?: string } };

    expect(response.status).toBe(201);
    expect(body.trip?.id).toBe('trip-1');
  });

  it('reads the subscription via the admin (service-role) client, not the browser client', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = {
      data: [],
      single: {
        data: { id: 'trip-1', trip_name: 'Test Trip', organization_id: ORG_ALPHA },
        error: null,
      },
      error: null,
    };
    adminResponses.trip_settings = {
      data: {
        max_group_size: 15,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: -1 },
        },
      ],
      error: null,
    };
    browserResponses.organization_subscriptions = { data: [], error: null };

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { trip?: { id?: string } };

    expect(response.status).toBe(201);
    expect(body.trip?.id).toBe('trip-1');
  });
});

// Card #562: a trip whose end date already passed would be archived from the
// start, so the route refuses it before inserting anything.
describe('POST /api/trips — past end date', () => {
  it('returns 400 with the Dutch reason when the end date lies before today', async () => {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    const pastBody = buildValidBody(ORG_ALPHA);
    pastBody.formData = { ...pastBody.formData, start_date: '2000-01-01', end_date: '2000-01-14' };

    const response = await POST(buildPostRequest(pastBody));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe('De einddatum ligt in het verleden. Kies een einddatum vanaf vandaag.');
  });
});

// Card #662: a duplicate trip name is a 409 with a clear sentence; any other
// failure keeps HTTP 500 and alerting but never shows "Internal server error".
describe('POST /api/trips — insert failures', () => {
  function arrangeInsertFailure(error: unknown) {
    anonGetUserResponse = { data: { user: { id: AUTH_USER_ID } }, error: null };
    adminResponses.users = {
      data: [
        {
          id: DB_USER_ID,
          role: ['organizer'],
          login_app_id: null,
          status: 'active',
          organization_id: ORG_ALPHA,
        },
      ],
      error: null,
    };
    adminResponses.trips = { data: [], single: { data: null, error }, error: null };
    adminResponses.trip_settings = {
      data: {
        max_group_size: 15,
        notify_on_schedule_change: true,
        show_schedule_days_before_departure: 7,
        send_survey_days_after_trip: 1,
        auto_deactivate_pilgrims_days_after_trip: 14,
      },
      error: null,
    };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: -1 },
        },
      ],
      error: null,
    };
  }

  it('returns 409 with the duplicate-name sentence on a slug unique violation', async () => {
    arrangeInsertFailure({
      code: '23505',
      message: 'duplicate key value violates unique constraint "trips_organization_id_slug_key"',
    });

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(409);
    expect(body.error).toBe('Er bestaat al een reis met deze naam. Kies een andere naam.');
  });

  it('returns 500 with the friendly sentence and still alerts on an unexpected failure', async () => {
    sendAlertMock.mockClear();
    arrangeInsertFailure({ code: 'XX000', message: 'boom' });

    const response = await POST(buildPostRequest(buildValidBody(ORG_ALPHA)));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe(
      'De reis kon niet worden aangemaakt. Probeer het opnieuw. Blijft het misgaan, neem dan contact op met support.',
    );
    expect(body.error).not.toContain('Internal server error');
    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'api.trips.create.unhandled' }),
    );
  });
});
