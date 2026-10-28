import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================
// Table-keyed, thenable Supabase query-builder mock (same pattern as
// tests/unit/lib/services/cron/activation-reminder-service.test.ts).
//
// Every `.from(table)` call resolves to whatever `tableResults` holds for
// that table when awaited, regardless of which filter/order/limit methods
// are chained onto it.
// ============================================

type QueryResult = { data: unknown; error: unknown };

const tableResults = new Map<string, QueryResult>();

function chainable(result: QueryResult): object {
  const proxy: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return (resolve: (value: QueryResult) => unknown) =>
            Promise.resolve(result).then(resolve);
        }
        return () => proxy;
      },
    },
  );
  return proxy;
}

const fromMock = vi.fn((table: string) =>
  chainable(tableResults.get(table) ?? { data: null, error: null }),
);
const rpcMock = vi.fn(async () => ({ data: null, error: null }));
const generateLinkMock = vi.fn(async () => ({
  data: { properties: { action_link: 'https://app.rihlaah.com/activate?token=xyz' } },
  error: null,
}));

vi.mock('@/lib/services/pilgrim/pilgrim-organization-guard', () => ({
  refusePilgrimAccess: vi.fn(async () => null),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: fromMock,
    rpc: rpcMock,
    auth: { admin: { generateLink: generateLinkMock } },
  }),
}));

const brandingFixture = {
  companyName: 'Test Org',
  companyEmail: 'org@test.nl',
  companyPhone: '',
  logoUrl: '',
  buttonColor: '#000000',
  headerBackgroundColor: '#000000',
};
const getOrganizationBrandingMock = vi.fn(async (_organizationId: string) => ({
  branding: brandingFixture,
}));

vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: (organizationId: string) => getOrganizationBrandingMock(organizationId),
}));

const sendBrandedActivationEmailMock = vi.fn(async (_params: unknown) => ({
  success: true,
  data: {},
}));

vi.mock('@/lib/email/account-activation', () => ({
  sendBrandedActivationEmail: (params: unknown) => sendBrandedActivationEmailMock(params),
}));

const sendAlertMock = vi.fn();

vi.mock('@/lib/monitoring/alert', () => ({
  sendAlert: (...args: unknown[]) => sendAlertMock(...args),
}));

beforeEach(() => {
  tableResults.clear();
  fromMock.mockClear();
  rpcMock.mockClear();
  generateLinkMock.mockClear();
  getOrganizationBrandingMock.mockClear();
  sendBrandedActivationEmailMock.mockClear();
  sendAlertMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function setActivePilgrimFixture() {
  tableResults.set('pilgrims', {
    data: {
      id: 'pil-1',
      first_name: 'Amina',
      email: 'pilgrim@test.nl',
      organization_id: 'org-1',
      auth_user_id: 'auth-1',
    },
    error: null,
  });
  tableResults.set('users', { data: { id: 'user-1', status: 'active' }, error: null });
}

describe('reinvitePilgrim', () => {
  it('sends the activation email with the upcoming trip name, dates and isOrganizer:false', async () => {
    setActivePilgrimFixture();
    tableResults.set('trip_pilgrims', {
      data: {
        trips: { trip_name: 'Umrah Reis', start_date: '2026-03-12', end_date: '2026-03-22' },
      },
      error: null,
    });

    const { reinvitePilgrim } = await import('@/lib/services/pilgrim/reinvite-service');
    const result = await reinvitePilgrim('pil-1');

    expect(result).toEqual({ success: true, message: 'Uitnodiging is verstuurd.' });
    expect(sendBrandedActivationEmailMock).toHaveBeenCalledTimes(1);

    const call = sendBrandedActivationEmailMock.mock.calls[0]![0] as Record<string, unknown>;
    expect(call.to).toBe('pilgrim@test.nl');
    expect(call.tripName).toBe('Umrah Reis');
    expect(call.tripStartDate).toBe('12 maart 2026');
    expect(call.tripEndDate).toBe('22 maart 2026');
    expect(call.isOrganizer).toBe(false);
  });

  it('degrades to a tripName-less email when the pilgrim has no linked trip at all', async () => {
    setActivePilgrimFixture();
    tableResults.set('trip_pilgrims', { data: null, error: null });

    const { reinvitePilgrim } = await import('@/lib/services/pilgrim/reinvite-service');
    const result = await reinvitePilgrim('pil-1');

    expect(result.success).toBe(true);
    const call = sendBrandedActivationEmailMock.mock.calls[0]![0] as Record<string, unknown>;
    expect(call.tripName).toBeUndefined();
    expect(call.isOrganizer).toBe(false);
  });

  it('returns a validation message when the pilgrim has no linked account', async () => {
    tableResults.set('pilgrims', {
      data: {
        id: 'pil-2',
        first_name: 'Ahmed',
        email: 'a@test.nl',
        organization_id: 'org-1',
        auth_user_id: null,
      },
      error: null,
    });

    const { reinvitePilgrim } = await import('@/lib/services/pilgrim/reinvite-service');
    const result = await reinvitePilgrim('pil-2');

    expect(result.success).toBe(false);
    expect(sendBrandedActivationEmailMock).not.toHaveBeenCalled();
  });
});
