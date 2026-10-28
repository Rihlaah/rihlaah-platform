import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

let cookieUser: { id: string } | null = { id: 'auth-1' };
let callerOrganizationId: string | null = 'org-caller';
const authorizeStripeConnectMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: cookieUser } }) },
  }),
}));
vi.mock('@/lib/auth/organizer-caller', () => ({
  resolveOrganizerCaller: async () =>
    callerOrganizationId
      ? { userId: 'u1', organizationId: callerOrganizationId, roles: ['organizer'], actorId: 'u1' }
      : null,
}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({ authenticateOrganizer: vi.fn() }));
vi.mock('@/lib/services/stripe/stripe-connect-service', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  authorizeStripeConnect: (...args: unknown[]) => authorizeStripeConnectMock(...args),
}));

const DASHBOARD = 'https://preview.test/dashboard/organisator/mijn-organisatie';

async function callCallback(query: string) {
  const { GET } = await import('@/app/api/organizer/stripe-connect/authorize/route');
  const req = new NextRequest(
    `https://preview.test/api/organizer/stripe-connect/authorize?${query}`,
  );
  return GET(req);
}

beforeEach(() => {
  vi.clearAllMocks();
  cookieUser = { id: 'auth-1' };
  callerOrganizationId = 'org-caller';
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GET /api/organizer/stripe-connect/authorize (Stripe OAuth redirect)', () => {
  it('redirects to Mijn organisatie on success', async () => {
    authorizeStripeConnectMock.mockResolvedValue({ stripeAccountId: 'acct_1' });

    const res = await callCallback('code=good');

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?stripe_connect=success`);
    expect(authorizeStripeConnectMock).toHaveBeenCalledWith({
      code: 'good',
      organizationId: 'org-caller',
    });
  });

  it('redirects with stripe_error instead of a 500 for a bogus code', async () => {
    authorizeStripeConnectMock.mockRejectedValue(new Error('invalid code'));

    const res = await callCallback('code=bogus');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${DASHBOARD}?stripe_error=oauth_failed`);
  });

  it('redirects with stripe_error=session when there is no organizer session', async () => {
    cookieUser = null;

    const res = await callCallback('code=good');

    expect(res.headers.get('location')).toBe(`${DASHBOARD}?stripe_error=session`);
    expect(authorizeStripeConnectMock).not.toHaveBeenCalled();
  });
});
