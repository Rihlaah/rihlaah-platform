import { readdirSync } from 'node:fs';
import path from 'node:path';

import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type TwoLoginDb } from '../../stubs/two-login-db';

// Card #818: every organizer route refuses a login that is not an active organizer. The routes are
// read from disk, so a new one is checked without anyone adding it here.

process.env.STRIPE_SECRET_KEY = 'test-key';
process.env.RESEND_API_KEY = 'test-key';
process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';

const ORG = '00000000-0000-4000-8000-0000000000aa';
const ID = '00000000-0000-4000-8000-0000000000bb';
const LOGIN = 'login-1';
const REFUSALS = [401, 403];
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** Browser redirects from Stripe and Mollie: they answer with a redirect and have their own tests. */
const REDIRECT_CALLBACKS = [
  'GET organizer/stripe-connect/authorize',
  'GET organizer/mollie-connect/callback',
];

const state = vi.hoisted(() => ({ db: null as unknown }));
const db = () => state.db as TwoLoginDb;
const session = {
  auth: {
    getUser: async () => ({ data: { user: { id: LOGIN, email: 'x@example.test' } }, error: null }),
  },
  rpc: async () => ({ data: null, error: null }),
  from: (table: string) => db().client.from(table),
};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ ...db().client, auth: session.auth }),
}));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => session }));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: () => session }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/helpers/env', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isDevEnv: () => true,
}));

/** Valid input for every route that reads its body before it looks at the caller. */
const VALID_BODY = {
  expected_version: 0,
  expected_total: 0,
  note_text: 'Note',
  organization_id: ORG,
  first_name: 'Fatima',
  last_name: 'Test',
  email: 'fatima@example.test',
  status: 'active',
};
const FILE_ROUTES = ['import/bookings', 'organizer/hajj/guide-photo'];

function bodyFor(route: string): FormData | string {
  if (!FILE_ROUTES.includes(route)) {
    return JSON.stringify(VALID_BODY);
  }
  const form = new FormData();
  form.set('file', new File(['x'], 'photo.png', { type: 'image/png' }));
  return form;
}

type Handler = (request: NextRequest, context: { params: Promise<unknown> }) => Promise<Response>;

const API_ROOT = path.resolve('src/app/api');
const ROUTES = [
  'import/bookings',
  ...readdirSync(path.join(API_ROOT, 'organizer'), { recursive: true, encoding: 'utf8' })
    .filter((file) => path.basename(file) === 'route.ts')
    .map((file) => path.join('organizer', path.dirname(file))),
].sort();

const modules = import.meta.glob<Partial<Record<string, Handler>>>(
  '../../../src/app/api/{organizer,import}/**/route.ts',
);

async function handlersOf(route: string): Promise<[string, Handler][]> {
  const routeModule = await modules[`../../../src/app/api/${route}/route.ts`]!();
  return METHODS.flatMap((method): [string, Handler][] => {
    const handler = routeModule[method];
    const isCallback = REDIRECT_CALLBACKS.includes(`${method} ${route}`);
    const isTemplate = method === 'GET' && route === 'import/bookings';
    return handler && !isCallback && !isTemplate ? [[method, handler]] : [];
  });
}

function requestTo(route: string, method: string): NextRequest {
  const query = `start_date=2026-01-01&end_date=2026-12-31&organization_id=${ORG}&organizationId=${ORG}&seasonId=${ID}`;
  return new NextRequest(`https://app.test/api/${route.replace(/\[\w+\]/g, ID)}?${query}`, {
    method,
    headers: {
      authorization: 'Bearer token',
      'x-organization-id': ORG,
    },
    ...(method === 'GET' ? {} : { body: bodyFor(route) }),
  });
}

async function answersOf(route: string): Promise<Record<string, number>> {
  const names = [...route.matchAll(/\[(\w+)\]/g)].map(([, name]) => name);
  const params = Promise.resolve(Object.fromEntries(names.map((name) => [name, ID])));
  const answers: Record<string, number> = {};
  for (const [method, handler] of await handlersOf(route)) {
    answers[method] = (await handler(requestTo(route, method), { params })).status;
  }
  return answers;
}

function seedCaller(role: string[], status = 'active') {
  db().tables.organizations = [{ id: ORG, company_name: 'Travel' }];
  db().tables.users = [
    { id: 'row-1', auth_user_id: LOGIN, organization_id: ORG, role, status, login_app_id: null },
  ];
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [ORG]: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

it('finds the routes that touch money and customer data', () => {
  expect(ROUTES).toEqual(
    expect.arrayContaining([
      'organizer/stripe-connect/authorize',
      'organizer/stripe-connect/onboard-url',
      'organizer/mollie-connect/authorize-url',
      'organizer/mollie-connect/disconnect',
      'organizer/bookings/[bookingId]/amendments',
      'organizer/bookings/[bookingId]/invoices',
      'organizer/bookings/[bookingId]/notes',
      'organizer/statistieken',
    ]),
  );
});

describe.each(ROUTES)('/api/%s', (route) => {
  it.each([
    ['a pilgrim', ['pilgrim'], 'active'],
    ['a begeleider', ['guide'], 'active'],
    ['a marketer', ['marketer'], 'active'],
    ['a blocked organizer', ['organizer'], 'inactive'],
  ])('refuses %s', async (_who, role, status) => {
    seedCaller(role, status);

    const answers = await answersOf(route);

    for (const [method, answer] of Object.entries(answers)) {
      expect(REFUSALS, `${method} answered ${answer}`).toContain(answer);
    }
  });
});
