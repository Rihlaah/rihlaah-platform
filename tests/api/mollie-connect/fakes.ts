import { NextRequest } from 'next/server';

import { vi } from 'vitest';

// Test doubles shared by the Mollie connect route tests: a recording fake of
// the service-role Supabase client and a URL-routed fake of fetch for Mollie.

type Result = { data: unknown; error: unknown };
type Filter = [string, string, unknown];

export interface RecordedOp {
  table: string;
  kind: 'select' | 'insert' | 'update';
  payload?: unknown;
  columns?: string;
  filters: Filter[];
}

const EMPTY: Result = { data: null, error: null };

function createFakeAdmin() {
  const ops: RecordedOp[] = [];
  const responses = new Map<string, Result>();
  const rpcResponses = new Map<string, Result>();
  const rpc = vi.fn(async (name: string) => rpcResponses.get(name) ?? EMPTY);

  function from(table: string) {
    const op: RecordedOp = { table, kind: 'select', filters: [] };
    ops.push(op);
    const resolve = () => responses.get(`${table}.${op.kind}`) ?? EMPTY;
    const builder = {
      select(columns: string) {
        op.columns ??= columns;
        return builder;
      },
      insert(payload: unknown) {
        op.kind = 'insert';
        op.payload = payload;
        return builder;
      },
      update(payload: unknown) {
        op.kind = 'update';
        op.payload = payload;
        return builder;
      },
      eq: (column: string, value: unknown) => filter('eq', column, value),
      is: (column: string, value: unknown) => filter('is', column, value),
      gt: (column: string, value: unknown) => filter('gt', column, value),
      maybeSingle: async () => resolve(),
      then: (onFulfilled: (value: Result) => unknown, onRejected?: (reason: unknown) => unknown) =>
        Promise.resolve(resolve()).then(onFulfilled, onRejected),
    };
    function filter(kind: string, column: string, value: unknown) {
      op.filters.push([kind, column, value]);
      return builder;
    }
    return builder;
  }

  return {
    admin: { from, rpc },
    ops,
    rpc,
    respond(table: string, kind: RecordedOp['kind'], result: Result) {
      responses.set(`${table}.${kind}`, result);
    },
    respondRpc(name: string, result: Result) {
      rpcResponses.set(name, result);
    },
    opsOn(table: string, kind: RecordedOp['kind']) {
      return ops.filter((op) => op.table === table && op.kind === kind);
    },
    reset() {
      ops.length = 0;
      responses.clear();
      rpcResponses.clear();
      rpc.mockClear();
    },
  };
}

export const fakeAdmin = createFakeAdmin();

export type MollieHandler = (init: RequestInit) => Response;

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

// Routes `${METHOD} ${url}` to a handler; an unknown call fails the test.
export function stubMollieFetch(handlers: Record<string, MollieHandler>) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url}`;
    const handler = handlers[key];
    if (!handler) {
      throw new Error(`Unexpected fetch: ${key}`);
    }
    return handler(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function fetchCalls(fetchMock: ReturnType<typeof vi.fn>): Array<[string, RequestInit]> {
  return fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
}

let ipCounter = 0;

export function organizerRequest(path: string, method = 'GET', authorization = 'Bearer t') {
  ipCounter += 1;
  return new NextRequest(`https://preview.test/api/organizer/mollie-connect/${path}`, {
    method,
    headers: {
      'x-forwarded-for': `10.30.8.${ipCounter}`,
      ...(authorization ? { authorization } : {}),
    },
  });
}

export const CALLER = {
  userId: 'auth-1',
  dbUserId: 'user-1',
  organizationId: 'org-caller',
  actorId: 'user-1',
};

export const MOLLIE_ORGANIZATION_ROW = {
  id: 'org-caller',
  company_name: 'Umrah Travel BV',
  slug: 'umrah-travel',
  payment_processor: 'mollie',
  mollie_organization_id: null,
  mollie_organization_name: null,
  mollie_profile_id: null,
  mollie_onboarding_status: null,
  mollie_can_receive_payments: false,
  mollie_methods: {},
  mollie_connected_at: null,
  mollie_disconnected_reason: null,
};

export const CONNECTED_ORGANIZATION_ROW = {
  ...MOLLIE_ORGANIZATION_ROW,
  mollie_organization_id: 'org_123',
  mollie_organization_name: 'Umrah Travel BV',
  mollie_profile_id: 'pfl_main',
  mollie_onboarding_status: 'in-review',
  mollie_connected_at: '2026-10-16T09:00:00.000Z',
};

export function setMollieEnv(): void {
  process.env.MOLLIE_CLIENT_ID = 'app_client';
  process.env.MOLLIE_CLIENT_SECRET = 'client_secret';
  process.env.MOLLIE_REDIRECT_URI = 'https://app.test/api/organizer/mollie-connect/callback';
  process.env.MOLLIE_PARTNER_ACCESS_TOKEN = 'access_partner';
  delete process.env.MOLLIE_MODE;
}

export function clearMollieEnv(): void {
  for (const key of [
    'MOLLIE_CLIENT_ID',
    'MOLLIE_CLIENT_SECRET',
    'MOLLIE_REDIRECT_URI',
    'MOLLIE_PARTNER_ACCESS_TOKEN',
    'MOLLIE_MODE',
  ]) {
    delete process.env[key];
  }
}
