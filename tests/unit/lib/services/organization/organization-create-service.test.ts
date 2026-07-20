import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizationBusinessRuleError } from '@/lib/services/organization/organization-errors';

// ── Admin client fake ────────────────────────────────────────────────────────
// Each Supabase operation the service performs maps to a unique composite key
// `table:op:terminal:count`. Tests supply a `responses` map keyed by that
// composite, so the dispatch stays branch-free.

interface AdminCall {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  terminal: 'single' | 'maybeSingle' | 'await';
  count: boolean;
  payload?: Record<string, unknown>;
  filters: Record<string, unknown>;
}

interface AdminResult {
  data?: unknown;
  error?: unknown;
  count?: number;
}

type Responder = (call: AdminCall) => AdminResult;

const calls: AdminCall[] = [];
let responses: Record<string, Responder> = {};

function keyOf(call: AdminCall): string {
  return `${call.table}:${call.op}:${call.terminal}:${call.count}`;
}

function handle(call: AdminCall): AdminResult {
  const responder = responses[keyOf(call)];
  return responder ? responder(call) : { data: null, error: null };
}

function makeChain(table: string) {
  const state: AdminCall = { table, op: 'select', terminal: 'await', count: false, filters: {} };

  const resolve = (terminal: AdminCall['terminal']) => {
    state.terminal = terminal;
    const snapshot = { ...state, filters: { ...state.filters } };
    calls.push(snapshot);
    return Promise.resolve(handle(snapshot));
  };

  const chain = {
    insert(payload: Record<string, unknown>) {
      state.op = 'insert';
      state.payload = payload;
      return chain;
    },
    update(payload: Record<string, unknown>) {
      state.op = 'update';
      state.payload = payload;
      return chain;
    },
    delete() {
      state.op = 'delete';
      return chain;
    },
    select(_columns?: unknown, options?: { count?: string; head?: boolean }) {
      if (options?.count) {
        state.count = true;
      }
      return chain;
    },
    eq(column: string, value: unknown) {
      state.filters[column] = value;
      return chain;
    },
    contains() {
      return chain;
    },
    order() {
      return chain;
    },
    limit() {
      return chain;
    },
    single() {
      return resolve('single');
    },
    maybeSingle() {
      return resolve('maybeSingle');
    },
    then(onFulfilled: (value: AdminResult) => unknown, onRejected?: (reason: unknown) => unknown) {
      return resolve('await').then(onFulfilled, onRejected);
    },
  };

  return chain;
}

const fromMock = vi.fn((table: string) => makeChain(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const createAuthUserMock = vi.fn();
vi.mock('@/lib/services/auth/auth-user-service', () => ({
  createAuthUser: (...args: unknown[]) => createAuthUserMock(...args),
}));

const getLimitsMock = vi.fn();
vi.mock('@/lib/repositories/subscription-repository', () => ({
  subscriptionPlanService: {
    getLimitsForOrganizationAdmin: (...args: unknown[]) => getLimitsMock(...args),
  },
}));

const baseOrganization = {
  company_name: 'Reizen BV',
  address: 'Straat 1',
  email: 'info@reizen.test',
  postal_code: '1000AA',
  phone: '010',
  city: 'Rotterdam',
  mobile: '06',
  status: 'active',
  contactFirstName: 'A',
  contactLastName: 'B',
  contactMobile: '06',
  contactEmail: 'contact@reizen.test',
  iban: 'NL00',
  vatNumber: 'NL1',
  billingEmail: 'billing@reizen.test',
  cocNumber: '123',
  subscription_plan: '',
};

function organizer(email: string) {
  return { first_name: 'First', last_name: 'Last', email, mobile: '06', status: 'active' };
}

const ORG_INSERT = 'organizations:insert:single:false';
const SUB_INSERT = 'organization_subscriptions:insert:single:false';
const USER_COUNT = 'users:select:await:true';
const USER_EXISTS = 'users:select:maybeSingle:false';
const USER_INSERT = 'users:insert:single:false';
const USER_ROLLBACK_FETCH = 'users:select:single:false';
const USER_UPDATE = 'users:update:single:false';
const USER_DELETE = 'users:delete:await:false';

beforeEach(() => {
  calls.length = 0;
  responses = {};
  fromMock.mockClear();
  createAuthUserMock.mockReset();
  getLimitsMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

async function importService() {
  return import('@/lib/services/organization/organization-create-service');
}

describe('createOrganizationWithOrganizersAndUsers', () => {
  it('creates only the organization when there are no organizers and no plan', async () => {
    responses = { [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }) };

    const { createOrganizationWithOrganizersAndUsers } = await importService();
    const result = await createOrganizationWithOrganizersAndUsers({
      organization: { ...baseOrganization, subscription_plan: '' },
      organizers: [],
      createdBy: 'db-user-1',
    });

    expect(result.organization.id).toBe('org-1');
    expect(result.organizers).toHaveLength(0);
    expect(result.users).toHaveLength(0);
    expect(result.subscription).toBeNull();
    expect(createAuthUserMock).not.toHaveBeenCalled();
    expect(calls.some((c) => c.table === 'organization_subscriptions')).toBe(false);
  });

  it('creates the organization, subscription and two organizer users (happy path)', async () => {
    getLimitsMock.mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: -1 });
    createAuthUserMock
      .mockResolvedValueOnce({ success: true, userId: 'auth-1' })
      .mockResolvedValueOnce({ success: true, userId: 'auth-2' });

    let insertedUsers = 0;
    responses = {
      [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }),
      [SUB_INSERT]: () => ({ data: { id: 'sub-1' }, error: null }),
      [USER_COUNT]: () => ({ count: insertedUsers, error: null }),
      [USER_EXISTS]: () => ({ data: null, error: null }),
      [USER_INSERT]: () => {
        insertedUsers += 1;
        return { data: { id: `user-${insertedUsers}` }, error: null };
      },
    };

    const { createOrganizationWithOrganizersAndUsers } = await importService();
    const result = await createOrganizationWithOrganizersAndUsers({
      organization: { ...baseOrganization, subscription_plan: 'plan-1' },
      organizers: [organizer('one@x.test'), organizer('two@x.test')],
      createdBy: 'db-user-1',
    });

    expect(result.subscription).toEqual({ id: 'sub-1' });
    expect(result.organizers.map((u) => u.id)).toEqual(['user-1', 'user-2']);
    expect(result.users).toEqual(result.organizers);
    expect(createAuthUserMock).toHaveBeenCalledTimes(2);
    expect(createAuthUserMock).toHaveBeenCalledWith({
      email: 'one@x.test',
      password: 'TempPassword123!',
    });
  });

  it('rejects before any insert when organizers are given without a plan', async () => {
    const { createOrganizationWithOrganizersAndUsers } = await importService();

    await expect(
      createOrganizationWithOrganizersAndUsers({
        organization: { ...baseOrganization, subscription_plan: '' },
        organizers: [organizer('one@x.test')],
        createdBy: 'db-user-1',
      }),
    ).rejects.toThrow(OrganizationBusinessRuleError);

    // Pre-flight guard: nothing may have touched the database.
    expect(calls).toHaveLength(0);
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });

  it('rejects with the Dutch reason when the plan yields no active subscription', async () => {
    getLimitsMock.mockResolvedValue(null);
    responses = {
      [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }),
      [SUB_INSERT]: () => ({ data: null, error: { message: 'invalid plan' } }),
      [USER_COUNT]: () => ({ count: 0, error: null }),
    };

    const { createOrganizationWithOrganizersAndUsers } = await importService();

    await expect(
      createOrganizationWithOrganizersAndUsers({
        organization: { ...baseOrganization, subscription_plan: 'plan-1' },
        organizers: [organizer('one@x.test')],
        createdBy: 'db-user-1',
      }),
    ).rejects.toThrow('Geen actief abonnement gevonden. Neem contact op met uw accountmanager.');

    // Limit check runs before auth-user creation.
    expect(createAuthUserMock).not.toHaveBeenCalled();
  });

  it('rolls back the first organizer user when the second organizer fails', async () => {
    getLimitsMock.mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: -1 });
    createAuthUserMock
      .mockResolvedValueOnce({ success: true, userId: 'auth-1' })
      .mockResolvedValueOnce({ success: true, userId: 'auth-2' });

    let insertedUsers = 0;
    responses = {
      [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }),
      [SUB_INSERT]: () => ({ data: { id: 'sub-1' }, error: null }),
      [USER_COUNT]: () => ({ count: insertedUsers, error: null }),
      [USER_EXISTS]: () => ({ data: null, error: null }),
      [USER_INSERT]: () => {
        insertedUsers += 1;
        if (insertedUsers === 2) {
          return { data: null, error: { code: '500', message: 'boom' } };
        }
        return { data: { id: `user-${insertedUsers}`, role: ['organizer'] }, error: null };
      },
      [USER_ROLLBACK_FETCH]: () => ({
        data: { id: 'user-1', role: ['organizer'] },
        error: null,
      }),
      [USER_DELETE]: () => ({ data: null, error: null }),
    };

    const { createOrganizationWithOrganizersAndUsers } = await importService();

    await expect(
      createOrganizationWithOrganizersAndUsers({
        organization: { ...baseOrganization, subscription_plan: 'plan-1' },
        organizers: [organizer('one@x.test'), organizer('two@x.test')],
        createdBy: 'db-user-1',
      }),
    ).rejects.toThrow('Failed to create user account: boom');

    const deletedFirstUser = calls.some(
      (c) => c.table === 'users' && c.op === 'delete' && c.filters.id === 'user-1',
    );
    expect(deletedFirstUser).toBe(true);
  });

  it('omits the organization status when the form leaves it unselected', async () => {
    responses = { [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }) };

    const { createOrganizationWithOrganizersAndUsers } = await importService();
    await createOrganizationWithOrganizersAndUsers({
      organization: { ...baseOrganization, status: '' },
      organizers: [],
      createdBy: 'db-user-1',
    });

    const orgInsert = calls.find((c) => c.table === 'organizations' && c.op === 'insert');
    // undefined is stripped at serialization, so the column falls back to its
    // DB default ('pending') instead of tripping organizations_status_check.
    expect(orgInsert?.payload?.status).toBeUndefined();
  });

  it('defaults organizer status to active when the form leaves it unselected', async () => {
    getLimitsMock.mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: -1 });
    createAuthUserMock.mockResolvedValueOnce({ success: true, userId: 'auth-1' });

    responses = {
      [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }),
      [SUB_INSERT]: () => ({ data: { id: 'sub-1' }, error: null }),
      [USER_COUNT]: () => ({ count: 0, error: null }),
      [USER_EXISTS]: () => ({ data: null, error: null }),
      [USER_INSERT]: () => ({ data: { id: 'user-1' }, error: null }),
    };

    const { createOrganizationWithOrganizersAndUsers } = await importService();
    await createOrganizationWithOrganizersAndUsers({
      organization: { ...baseOrganization, subscription_plan: 'plan-1' },
      organizers: [{ ...organizer('one@x.test'), status: '' }],
      createdBy: 'db-user-1',
    });

    const userInsert = calls.find((c) => c.table === 'users' && c.op === 'insert');
    // users_status_check only allows active/inactive and the users.status column default is
    // still the pre-rename 'actief', so the service must send an explicit valid value.
    expect(userInsert?.payload?.status).toBe('active');
  });

  it('leaves the existing status untouched when updating a user with an unselected status', async () => {
    getLimitsMock.mockResolvedValue({ maxOrganizers: -1, maxActieveReizen: -1 });
    createAuthUserMock.mockResolvedValueOnce({ success: true, userId: 'auth-1' });

    responses = {
      [ORG_INSERT]: () => ({ data: { id: 'org-1' }, error: null }),
      [SUB_INSERT]: () => ({ data: { id: 'sub-1' }, error: null }),
      [USER_COUNT]: () => ({ count: 0, error: null }),
      [USER_EXISTS]: () => ({ data: { id: 'user-1', role: ['pilgrim'] }, error: null }),
      [USER_UPDATE]: () => ({
        data: { id: 'user-1', role: ['pilgrim', 'organizer'] },
        error: null,
      }),
    };

    const { createOrganizationWithOrganizersAndUsers } = await importService();
    await createOrganizationWithOrganizersAndUsers({
      organization: { ...baseOrganization, subscription_plan: 'plan-1' },
      organizers: [{ ...organizer('one@x.test'), status: '' }],
      createdBy: 'db-user-1',
    });

    const userUpdate = calls.find((c) => c.table === 'users' && c.op === 'update');
    expect(userUpdate).toBeDefined();
    expect(userUpdate?.payload?.status).toBeUndefined();
  });
});
