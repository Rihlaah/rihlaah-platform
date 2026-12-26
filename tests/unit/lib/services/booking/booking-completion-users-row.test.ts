import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PilgrimCompletionData } from '@/lib/services/booking/booking-types';

// The service transitively imports `@/lib/email` (Resend) at module load.
// Provide a key so no real client is constructed during the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

// --- Mock fixtures controlled per test -------------------------------------

type UsersRow = { id: string; organization_id: string; email: string; auth_user_id: string | null };

const insertMock = vi.fn();
const updateMock = vi.fn();

let usersRows: UsersRow[] = [];
let insertError: { code: string; message: string } | null = null;

type Filters = Record<string, unknown>;

function matchesFilters(row: UsersRow, filters: Filters): boolean {
  return Object.entries(filters).every(([column, value]) => {
    const cell = row[column as keyof UsersRow];
    return Array.isArray(value) ? value.includes(cell?.toLowerCase()) : cell === value;
  });
}

function resolveUsers(filters: Filters, many: boolean) {
  const matches = usersRows.filter((row) => matchesFilters(row, filters));
  return { data: many ? matches : (matches[0] ?? null), error: null };
}

function makeQueryBuilder(table: string) {
  const filters: Filters = {};
  const respond = (many: boolean) =>
    Promise.resolve(table === 'users' ? resolveUsers(filters, many) : { data: null, error: null });
  const builder = {
    select: () => builder,
    in: (column: string, values: unknown) => ((filters[column] = values), builder),
    eq: (column: string, value: unknown) => ((filters[column] = value), builder),
    ilike: (column: string, value: unknown) => ((filters[column] = value), builder),
    is: () => builder,
    not: () => builder,
    limit: () => builder,
    maybeSingle: () => respond(false),
    single: () => respond(false),
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      respond(true).then(onFulfilled, onRejected),
    insert: (row: unknown) => {
      insertMock(table, row);
      return {
        select: () => ({ single: () => Promise.resolve({ data: null, error: insertError }) }),
      };
    },
    update: (patch: unknown) => {
      updateMock(table, patch);
      return { eq: () => ({ is: () => Promise.resolve({ data: null, error: null }) }) };
    },
  };
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => makeQueryBuilder(table),
    rpc: vi.fn(),
  }),
}));

vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: vi.fn(async () => ({
    authUserId: 'auth-pilgrim',
    appId: 'rihlaah',
    created: false,
    neverSignedIn: false,
  })),
  ProvisionAccountError: class ProvisionAccountError extends Error {},
}));

vi.mock('@/lib/actions/branding', () => ({ getOrganizationBranding: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: vi.fn() }));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const EMAIL = 'pilgrim@example.com';
const AUTH_ID = 'auth-pilgrim';

const pilgrim: PilgrimCompletionData = {
  booking_pilgrim_id: 'bp-1',
  first_name: 'Maryam',
  last_name: 'B',
  email: EMAIL,
};

beforeEach(() => {
  usersRows = [{ id: 'u-a', organization_id: ORG_A, email: EMAIL, auth_user_id: AUTH_ID }];
  insertError = null;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

async function enrichAtOrganizationB() {
  const { enrichPilgrimsWithAuth } =
    await import('@/lib/services/booking/booking-completion-service');
  return enrichPilgrimsWithAuth({ pilgrims: [pilgrim], organizationId: ORG_B });
}

describe('enrichPilgrimsWithAuth (users row per organization)', () => {
  it('inserts a users row at the second organization for an auth user known elsewhere', async () => {
    const result = await enrichAtOrganizationB();

    expect(result[0]?.auth_user_id).toBe(AUTH_ID);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock).toHaveBeenCalledWith(
      'users',
      expect.objectContaining({ auth_user_id: AUTH_ID, organization_id: ORG_B, email: EMAIL }),
    );
  });

  it('links the existing row without a login instead of inserting', async () => {
    usersRows.push({ id: 'u-b', organization_id: ORG_B, email: EMAIL, auth_user_id: null });

    await enrichAtOrganizationB();

    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledWith('users', { auth_user_id: AUTH_ID });
  });

  // Card #816: an address alone never moves a row to another login.
  it('leaves the row of another login alone', async () => {
    usersRows.push({ id: 'u-b', organization_id: ORG_B, email: EMAIL, auth_user_id: 'auth-other' });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await enrichAtOrganizationB();

    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('logs a warning and continues when the insert hits a unique violation', async () => {
    insertError = { code: '23505', message: 'duplicate key value' };
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await enrichAtOrganizationB();

    expect(result[0]?.auth_user_id).toBe(AUTH_ID);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[booking-completion]'), {
      organizationId: ORG_B,
      email: EMAIL,
      authUserId: AUTH_ID,
    });
  });

  it('still throws on any other insert error', async () => {
    insertError = { code: '42501', message: 'permission denied' };

    await expect(enrichAtOrganizationB()).rejects.toThrow('Failed to create public user');
  });
});
