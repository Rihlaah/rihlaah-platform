import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PilgrimCompletionData } from '@/lib/services/booking/booking-types';

// The service transitively imports `@/lib/email` (Resend) at module load.
// Provide a key so no real client is constructed during the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

// --- Mock fixtures controlled per test -------------------------------------

const insertMock = vi.fn();
// Card #587: every login comes from provision-account; the fixture maps an
// address to the login the backend would return.
let loginByEmail: Record<string, string> = {};
const provisionAccountMock = vi.fn(async (input: { email: string }) => ({
  authUserId: loginByEmail[input.email] ?? 'unexpected-auth-id',
  appId: 'rihlaah',
  created: !(input.email in loginByEmail),
  neverSignedIn: false,
}));
vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: (input: { email: string }) => provisionAccountMock(input),
  ProvisionAccountError: class ProvisionAccountError extends Error {},
}));

let existingUserByEmail: Record<string, { id: string; auth_user_id: string } | null> = {};
let mainBookingPilgrimId: string | null = null;

type Filters = Record<string, unknown>;
type Mode = 'await' | 'maybeSingle' | 'single';

function resolveResponse(table: string, filters: Filters, _mode: Mode) {
  if (table === 'booking_pilgrims') {
    return { data: mainBookingPilgrimId ? { id: mainBookingPilgrimId } : null, error: null };
  }
  if (table === 'users') {
    if ('email' in filters) {
      return { data: existingUserByEmail[filters['email'] as string] ?? null, error: null };
    }
    if ('auth_user_id' in filters) {
      return { data: null, error: null };
    }
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  const filters: Filters = {};
  const builder = {
    select: () => builder,
    in: (col: string, vals: unknown) => {
      filters[col] = vals;
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    not: () => builder,
    ilike: (col: string, val: unknown) => {
      filters[col] = val;
      return builder;
    },
    is: () => builder,
    limit: () => builder,
    order: () => builder,
    maybeSingle: () => Promise.resolve(resolveResponse(table, filters, 'maybeSingle')),
    single: () => Promise.resolve(resolveResponse(table, filters, 'single')),
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(resolveResponse(table, filters, 'await')).then(onFulfilled, onRejected),
    insert: (row: unknown) => {
      insertMock(table, row);
      return {
        select: () => ({
          single: () => Promise.resolve({ data: { id: 'new-user' }, error: null }),
        }),
      };
    },
    update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
  };
  return builder;
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: fromMock,
    rpc: vi.fn(),
  }),
}));

const rememberBookerLanguageMock = vi.fn(async (_authUserId: string | null) => {});
vi.mock('@/lib/i18n/server/booker-language', () => ({
  rememberBookerLanguage: (authUserId: string | null) => rememberBookerLanguageMock(authUserId),
}));

vi.mock('@/lib/actions/branding', () => ({ getOrganizationBranding: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: vi.fn() }));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));

const ORG_ID = 'org-1';

beforeEach(() => {
  provisionAccountMock.mockClear();
  loginByEmail = {};
  insertMock.mockClear();
  fromMock.mockClear();
  existingUserByEmail = {};
  mainBookingPilgrimId = null;
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/booking-completion-service');
}

describe('enrichPilgrimsWithAuth (language of the booker, card #703)', () => {
  it('keeps the request language on the login of the main booker', async () => {
    mainBookingPilgrimId = 'bp-main';
    loginByEmail = { 'main@example.com': 'auth-main' };
    existingUserByEmail = { 'main@example.com': { id: 'u-main', auth_user_id: 'auth-main' } };

    const { enrichPilgrimsWithAuth } = await importService();
    await enrichPilgrimsWithAuth({
      pilgrims: [
        {
          booking_pilgrim_id: 'bp-main',
          first_name: 'Zahra',
          last_name: 'A',
          email: 'main@example.com',
        },
      ],
      organizationId: ORG_ID,
    });

    expect(rememberBookerLanguageMock).toHaveBeenCalledExactlyOnceWith('auth-main');
  });

  it('keeps nothing when the main booker has no login', async () => {
    mainBookingPilgrimId = 'bp-main';

    const { enrichPilgrimsWithAuth } = await importService();
    await enrichPilgrimsWithAuth({
      pilgrims: [{ booking_pilgrim_id: 'bp-main', first_name: 'Zahra', last_name: 'A' }],
      organizationId: ORG_ID,
    });

    expect(rememberBookerLanguageMock).toHaveBeenCalledExactlyOnceWith(null);
  });
});

describe('enrichPilgrimsWithAuth (dependent two-pass)', () => {
  it('gives a dependent the main booker auth id and skips account creation', async () => {
    mainBookingPilgrimId = 'bp-main';
    loginByEmail = { 'main@example.com': 'auth-main' };
    existingUserByEmail = {
      'main@example.com': { id: 'u-main', auth_user_id: 'auth-main' },
    };

    const pilgrims: PilgrimCompletionData[] = [
      {
        booking_pilgrim_id: 'bp-main',
        first_name: 'Zahra',
        last_name: 'A',
        email: 'main@example.com',
      },
      {
        booking_pilgrim_id: 'bp-baby',
        first_name: 'Badr',
        last_name: 'A',
        use_main_booker_data: true,
        // no email
      },
    ];

    const { enrichPilgrimsWithAuth } = await importService();
    const result = await enrichPilgrimsWithAuth({ pilgrims, organizationId: ORG_ID });

    const main = result.find((p) => p.booking_pilgrim_id === 'bp-main');
    const baby = result.find((p) => p.booking_pilgrim_id === 'bp-baby');

    expect(main?.auth_user_id).toBe('auth-main');
    expect(baby?.auth_user_id).toBe('auth-main');
    expect(baby?.email).toBeUndefined();

    // No login and no users row of its own for the dependent.
    expect(provisionAccountMock).toHaveBeenCalledTimes(1);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('leaves dependents with a null auth id when the main booker has no email', async () => {
    mainBookingPilgrimId = 'bp-main';

    const pilgrims: PilgrimCompletionData[] = [
      { booking_pilgrim_id: 'bp-main', first_name: 'Zahra', last_name: 'A' }, // no email
      {
        booking_pilgrim_id: 'bp-baby',
        first_name: 'Badr',
        last_name: 'A',
        use_main_booker_data: true,
      },
    ];

    const { enrichPilgrimsWithAuth } = await importService();
    const result = await enrichPilgrimsWithAuth({ pilgrims, organizationId: ORG_ID });

    const main = result.find((p) => p.booking_pilgrim_id === 'bp-main');
    const baby = result.find((p) => p.booking_pilgrim_id === 'bp-baby');

    expect(main?.auth_user_id).toBeNull();
    expect(baby?.auth_user_id).toBeNull();
    expect(provisionAccountMock).not.toHaveBeenCalled();
  });

  it('does not alter a normal pilgrim that has its own email', async () => {
    mainBookingPilgrimId = 'bp-main';
    loginByEmail = { 'main@example.com': 'auth-main', 'kid@example.com': 'auth-kid' };
    existingUserByEmail = {
      'main@example.com': { id: 'u-main', auth_user_id: 'auth-main' },
      'kid@example.com': { id: 'u-kid', auth_user_id: 'auth-kid' },
    };

    const pilgrims: PilgrimCompletionData[] = [
      {
        booking_pilgrim_id: 'bp-main',
        first_name: 'Zahra',
        last_name: 'A',
        email: 'main@example.com',
      },
      {
        booking_pilgrim_id: 'bp-kid',
        first_name: 'Yusuf',
        last_name: 'A',
        email: 'kid@example.com',
        use_main_booker_data: false,
      },
    ];

    const { enrichPilgrimsWithAuth } = await importService();
    const result = await enrichPilgrimsWithAuth({ pilgrims, organizationId: ORG_ID });

    const kid = result.find((p) => p.booking_pilgrim_id === 'bp-kid');
    expect(kid?.auth_user_id).toBe('auth-kid');
    expect(kid?.email).toBe('kid@example.com');
  });
});

describe('enrichPilgrimsWithAuth (card #587 provisioning)', () => {
  it('asks provision-account for the login with no actor, never the users table', async () => {
    loginByEmail = { 'main@example.com': 'auth-main' };

    const { enrichPilgrimsWithAuth } = await importService();
    await enrichPilgrimsWithAuth({
      pilgrims: [
        {
          booking_pilgrim_id: 'bp-main',
          first_name: 'Z',
          last_name: 'A',
          email: 'main@example.com',
        },
      ],
      organizationId: ORG_ID,
    });

    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'main@example.com',
      organizationId: ORG_ID,
      role: 'pilgrim',
      actorAuthUserId: null,
    });
  });
});
