import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
    adminResponses.users = { data: { role: ['organizer'], organization_id: ORG_ID }, error: null };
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

  it('creates a Stripe account and persists it when none exists yet', async () => {
    adminResponses.users = { data: { role: ['organizer'], organization_id: ORG_ID }, error: null };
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
    adminResponses.users = { data: { role: ['admin'], organization_id: ORG_ID }, error: null };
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

  it('rejects a user with neither organizer nor admin role', async () => {
    adminResponses.users = { data: { role: ['pilgrim'], organization_id: ORG_ID }, error: null };

    const { generateOnboardUrl, StripeConnectError } = await importService();

    await expect(
      generateOnboardUrl({
        userContext: { authUserId: 'auth-1', email: 'p@test.nl' },
        baseUrl: 'https://app.rihlaah.test',
      }),
    ).rejects.toMatchObject(
      new StripeConnectError('Unauthorized - Organizer or admin access required', HTTP_FORBIDDEN),
    );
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

describe('TC-ONBOARD-007: authorizeStripeConnect', () => {
  it('rejects a request with no authorization code', async () => {
    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(authorizeStripeConnect({ code: '', state: null })).rejects.toMatchObject(
      new StripeConnectError('Missing required parameter: code', HTTP_BAD_REQUEST),
    );
    expect(oauthTokenMock).not.toHaveBeenCalled();
  });

  it('saves stripe_account_id on organizations when a state param is provided', async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    adminResponses.organizations = { data: { id: ORG_ID }, error: null };

    const { authorizeStripeConnect } = await importService();
    const result = await authorizeStripeConnect({ code: 'oauth-code', state: ORG_ID });

    expect(result).toEqual({ stripeAccountId: 'acct_connected' });
    expect(accountsRetrieveMock).not.toHaveBeenCalled();
    expect(updateCalls).toContainEqual({
      table: 'organizations',
      payload: { stripe_account_id: 'acct_connected' },
      id: ORG_ID,
    });
  });

  it('falls back to the connected account metadata when no state param is given', async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    accountsRetrieveMock.mockResolvedValue({ metadata: { organization_id: ORG_ID } });
    adminResponses.organizations = { data: { id: ORG_ID }, error: null };

    const { authorizeStripeConnect } = await importService();
    const result = await authorizeStripeConnect({ code: 'oauth-code', state: null });

    expect(accountsRetrieveMock).toHaveBeenCalledWith('acct_connected');
    expect(result).toEqual({ stripeAccountId: 'acct_connected' });
  });

  it('throws when neither state nor account metadata identify an organization', async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    accountsRetrieveMock.mockResolvedValue({ metadata: {} });

    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(authorizeStripeConnect({ code: 'oauth-code', state: null })).rejects.toMatchObject(
      new StripeConnectError(
        'Could not determine organization_id. Please provide state parameter.',
        HTTP_BAD_REQUEST,
      ),
    );
  });

  it('throws 404 when the organization does not exist', async () => {
    oauthTokenMock.mockResolvedValue({ stripe_user_id: 'acct_connected' });
    adminResponses.organizations = { data: null, error: { message: 'not found' } };

    const { authorizeStripeConnect, StripeConnectError } = await importService();

    await expect(
      authorizeStripeConnect({ code: 'oauth-code', state: ORG_ID }),
    ).rejects.toMatchObject(new StripeConnectError('Organization not found', HTTP_NOT_FOUND));
  });
});
