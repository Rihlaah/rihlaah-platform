import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) },
  }),
}));

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

interface AdminResponse {
  data?: unknown;
  error?: unknown;
}

const adminResponses: Record<string, AdminResponse> = {};
const updateCalls: { table: string; payload: Record<string, unknown>; id: unknown }[] = [];

function createQueryChain(table: string) {
  const filters: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    update: (payload: Record<string, unknown>) => {
      updateCalls.push({ table, payload, id: undefined });
      return chain;
    },
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      if (updateCalls.length > 0 && updateCalls[updateCalls.length - 1]!.table === table) {
        updateCalls[updateCalls.length - 1]!.id = value;
      }
      return chain;
    },
    single: async () => adminResponses[table] ?? { data: null, error: null },
    then: (resolve: (value: AdminResponse) => unknown) =>
      resolve(adminResponses[table] ?? { data: null, error: null }),
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => createQueryChain(table) }),
}));

const oauthTokenMock = vi.fn();
const accountsRetrieveMock = vi.fn();
const accountsCreateMock = vi.fn();
const accountLinksCreateMock = vi.fn();

vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(function StripeMock() {
    return {
      oauth: { token: (...args: unknown[]) => oauthTokenMock(...args) },
      accounts: {
        retrieve: (...args: unknown[]) => accountsRetrieveMock(...args),
        create: (...args: unknown[]) => accountsCreateMock(...args),
      },
      accountLinks: { create: (...args: unknown[]) => accountLinksCreateMock(...args) },
    };
  }),
}));

const ORG_ID = '00000000-0000-0000-0000-0000000000aa';

beforeEach(() => {
  for (const key of Object.keys(adminResponses)) {
    delete adminResponses[key];
  }
  updateCalls.length = 0;
  actingContext = { kind: 'organizer', roles: ['organizer'] };
  oauthTokenMock.mockReset();
  accountsRetrieveMock.mockReset();
  accountsCreateMock.mockReset();
  accountLinksCreateMock.mockReset();
  process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
});

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.STRIPE_SECRET_KEY;
});

async function importService() {
  return import('@/lib/services/stripe/stripe-connect-service');
}

describe('TC-ONBOARD-004: generateOnboardUrl', () => {
  it('reuses an existing stripe_account_id instead of creating a new account', async () => {
    adminResponses.users = {
      data: [
        { role: ['organizer'], organization_id: ORG_ID, login_app_id: null, status: 'active' },
      ],
      error: null,
    };
    adminResponses.organizations = { data: { stripe_account_id: 'acct_existing' }, error: null };
    accountLinksCreateMock.mockResolvedValue({
      url: 'https://connect.stripe.com/setup/x',
      expires_at: 4102444800,
    });

    const { generateOnboardUrl } = await importService();
    const result = await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: 'org@test.nl' },
      baseUrl: 'https://app.rihlaah.test',
    });

    expect(accountsCreateMock).not.toHaveBeenCalled();
    expect(accountLinksCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ account: 'acct_existing', type: 'account_onboarding' }),
    );
    expect(result.url).toBe('https://connect.stripe.com/setup/x');
    expect(result.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  // Card #818: the page sends the company it shows.
  it('refuses a company the caller does not organize', async () => {
    adminResponses.users = {
      data: [
        { role: ['organizer'], organization_id: ORG_ID, login_app_id: null, status: 'active' },
      ],
      error: null,
    };

    const { generateOnboardUrl } = await importService();

    await expect(
      generateOnboardUrl({
        userContext: { authUserId: 'auth-1', email: 'org@test.nl' },
        requestedOrganizationId: 'org-of-someone-else',
        baseUrl: 'https://app.rihlaah.test',
      }),
    ).rejects.toMatchObject({ statusCode: HTTP_FORBIDDEN });
    expect(accountLinksCreateMock).not.toHaveBeenCalled();
  });

  it('onboards the company on screen for an organizer of two', async () => {
    adminResponses.users = {
      data: ['org-other', ORG_ID].map((organization_id) => ({
        role: ['organizer'],
        organization_id,
        login_app_id: null,
        status: 'active',
      })),
      error: null,
    };
    adminResponses.organizations = { data: { stripe_account_id: 'acct_existing' }, error: null };
    accountLinksCreateMock.mockResolvedValue({ url: 'https://stripe.test/x', expires_at: 1 });

    const { generateOnboardUrl } = await importService();
    await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: 'org@test.nl' },
      requestedOrganizationId: ORG_ID,
      baseUrl: 'https://app.rihlaah.test',
    });

    const [[callArgs]] = accountLinksCreateMock.mock.calls;
    expect(callArgs.return_url).toContain(`state=${ORG_ID}`);
  });

  it('creates a Stripe account and persists it when none exists yet', async () => {
    adminResponses.users = {
      data: [
        { role: ['organizer'], organization_id: ORG_ID, login_app_id: null, status: 'active' },
      ],
      error: null,
    };
    adminResponses.organizations = { data: { stripe_account_id: null }, error: null };
    accountsCreateMock.mockResolvedValue({ id: 'acct_new' });
    accountLinksCreateMock.mockResolvedValue({
      url: 'https://connect.stripe.com/setup/y',
      expires_at: 4102444800,
    });

    const { generateOnboardUrl } = await importService();
    await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: 'org@test.nl' },
      baseUrl: 'https://app.rihlaah.test',
    });

    expect(accountsCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'standard',
        country: 'NL',
        metadata: { organization_id: ORG_ID, user_id: 'auth-1' },
      }),
    );
    expect(updateCalls).toContainEqual({
      table: 'organizations',
      payload: { stripe_account_id: 'acct_new' },
      id: ORG_ID,
    });
  });

  it('includes the organization id as the state parameter on the return/refresh URLs', async () => {
    adminResponses.users = {
      data: [
        { role: ['organizer'], organization_id: ORG_ID, login_app_id: null, status: 'active' },
      ],
      error: null,
    };
    adminResponses.organizations = { data: { stripe_account_id: 'acct_existing' }, error: null };
    accountLinksCreateMock.mockResolvedValue({
      url: 'https://connect.stripe.com/setup/z',
      expires_at: 4102444800,
    });

    const { generateOnboardUrl } = await importService();
    await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: undefined },
      baseUrl: 'https://app.rihlaah.test',
    });

    const [[callArgs]] = accountLinksCreateMock.mock.calls;
    expect(callArgs.return_url).toBe(
      `https://app.rihlaah.test/dashboard/organisator/mijn-organisatie?stripe_connect=success&state=${ORG_ID}`,
    );
    expect(callArgs.refresh_url).toBe(
      `https://app.rihlaah.test/dashboard/organisator/mijn-organisatie?stripe_connect=refresh&state=${ORG_ID}`,
    );
  });

  it.each([[['pilgrim']]])('rejects a %j user', async (role) => {
    adminResponses.users = {
      data: [{ role, organization_id: ORG_ID, login_app_id: null, status: 'active' }],
      error: null,
    };

    const { generateOnboardUrl, StripeConnectError } = await importService();

    await expect(
      generateOnboardUrl({
        userContext: { authUserId: 'auth-1', email: 'p@test.nl' },
        baseUrl: 'https://app.rihlaah.test',
      }),
    ).rejects.toMatchObject(
      new StripeConnectError('Unauthorized - Organizer access required', HTTP_FORBIDDEN),
    );
  });

  // Card #281: an admin without an org grant has no organizer identity at all.
  it.each([[['admin']], [['admin', 'organizer']]])(
    'rejects a %j user without a grant',
    async (role) => {
      actingContext = { kind: 'admin-no-grant' };
      adminResponses.users = {
        data: [{ role, organization_id: ORG_ID, login_app_id: null, status: 'active' }],
        error: null,
      };

      const { generateOnboardUrl, StripeConnectError } = await importService();

      await expect(
        generateOnboardUrl({
          userContext: { authUserId: 'auth-1', email: 'p@test.nl' },
          baseUrl: 'https://app.rihlaah.test',
        }),
      ).rejects.toMatchObject(
        new StripeConnectError('Unauthorized - User not found in database', HTTP_UNAUTHORIZED),
      );
    },
  );

  it('onboards the org an admin acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'adm' };
    adminResponses.organizations = { data: { stripe_account_id: 'acct_existing' }, error: null };
    accountLinksCreateMock.mockResolvedValue({ url: 'https://stripe.test/x', expires_at: 1 });

    const { generateOnboardUrl } = await importService();
    await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: 'a@test.nl' },
      baseUrl: 'https://app.rihlaah.test',
    });

    const [[callArgs]] = accountLinksCreateMock.mock.calls;
    expect(callArgs.account).toBe('acct_existing');
    expect(callArgs.return_url).toContain(`state=${ORG_ID}`);
  });

  it('creates the account without the admin email or id for an admin org grant', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'adm' };
    adminResponses.organizations = { data: { stripe_account_id: null }, error: null };
    accountsCreateMock.mockResolvedValue({ id: 'acct_new' });
    accountLinksCreateMock.mockResolvedValue({ url: 'https://stripe.test/x', expires_at: 1 });

    const { generateOnboardUrl } = await importService();
    await generateOnboardUrl({
      userContext: { authUserId: 'auth-1', email: 'admin@rihlaah.test' },
      baseUrl: 'https://app.rihlaah.test',
    });

    const [[createArgs]] = accountsCreateMock.mock.calls;
    expect(createArgs.email).toBeUndefined();
    expect(createArgs.metadata).toEqual({ organization_id: ORG_ID });
  });

  it('throws a config error when STRIPE_SECRET_KEY is missing', async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const { generateOnboardUrl, StripeConnectError } = await importService();

    await expect(
      generateOnboardUrl({
        userContext: { authUserId: 'auth-1', email: 'org@test.nl' },
        baseUrl: 'https://app.rihlaah.test',
      }),
    ).rejects.toBeInstanceOf(StripeConnectError);
  });
});

// NOTE: authorizeStripeConnect no longer accepts a client-supplied `state`
// org id (nor the account-metadata fallback) — the organization now always
// comes from the authenticated caller. The old state/metadata scenarios are
// covered by their absence: the service type only accepts `organizationId`.
describe('TC-ONBOARD-007: authorizeStripeConnect', () => {
  it('rejects a request with no authorization code', async () => {
    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(
      authorizeStripeConnect({ code: '', organizationId: ORG_ID }),
    ).rejects.toMatchObject(
      new StripeConnectError('Missing required parameter: code', HTTP_BAD_REQUEST),
    );
    expect(oauthTokenMock).not.toHaveBeenCalled();
  });

  it("saves stripe_account_id on the caller's organization", async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    adminResponses.organizations = { data: { id: ORG_ID }, error: null };

    const { authorizeStripeConnect } = await importService();
    const result = await authorizeStripeConnect({ code: 'oauth-code', organizationId: ORG_ID });

    expect(result).toEqual({ stripeAccountId: 'acct_connected' });
    expect(accountsRetrieveMock).not.toHaveBeenCalled();
    expect(updateCalls).toContainEqual({
      table: 'organizations',
      payload: { stripe_account_id: 'acct_connected' },
      id: ORG_ID,
    });
  });

  it('throws when the OAuth response has no stripe_user_id', async () => {
    oauthTokenMock.mockResolvedValue({});

    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(
      authorizeStripeConnect({ code: 'oauth-code', organizationId: ORG_ID }),
    ).rejects.toBeInstanceOf(StripeConnectError);
    expect(updateCalls).toHaveLength(0);
  });

  it('turns a code Stripe refuses into a Dutch 400 and stores nothing', async () => {
    oauthTokenMock.mockRejectedValue(new Error('Invalid authorization code'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { authorizeStripeConnect } = await importService();

    await expect(
      authorizeStripeConnect({ code: 'bogus', organizationId: ORG_ID }),
    ).rejects.toMatchObject({
      statusCode: HTTP_BAD_REQUEST,
      code: 'STRIPE_CONNECT_FAILED',
      message: 'Koppelen met Stripe is mislukt. Probeer het opnieuw.',
    });
    expect(updateCalls).toHaveLength(0);
  });

  it('throws 404 when the organization does not exist', async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    adminResponses.organizations = { data: null, error: { message: 'not found' } };

    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(
      authorizeStripeConnect({ code: 'oauth-code', organizationId: ORG_ID }),
    ).rejects.toMatchObject(new StripeConnectError('Organization not found', HTTP_NOT_FOUND));
  });
});
