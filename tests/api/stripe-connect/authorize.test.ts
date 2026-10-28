import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizerMock(...args),
}));

const authorizeStripeConnectMock = vi.fn();
vi.mock('@/lib/services/stripe/stripe-connect-service', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    authorizeStripeConnect: (...args: unknown[]) => authorizeStripeConnectMock(...args),
  };
});

let ipCounter = 0;

function makeRequest(body: unknown, authHeader = 'Bearer valid-token'): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/organizer/stripe-connect/authorize', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `10.6.0.${ipCounter}`,
      ...(authHeader ? { authorization: authHeader } : {}),
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  authenticateOrganizerMock.mockReset();
  authorizeStripeConnectMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/organizer/stripe-connect/authorize', () => {
  it('returns 401 when the caller has no valid bearer token', async () => {
    const { OrganizerAuthError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizerMock.mockRejectedValue(new OrganizerAuthError('No authorization token'));

    const { POST } = await import('@/app/api/organizer/stripe-connect/authorize/route');
    const res = await POST(makeRequest({ code: 'oauth-code' }, null as unknown as string));

    expect(res.status).toBe(401);
    expect(authorizeStripeConnectMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the caller is not an organizer/admin', async () => {
    const { OrganizerForbiddenError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizerMock.mockRejectedValue(
      new OrganizerForbiddenError('User organization not found'),
    );

    const { POST } = await import('@/app/api/organizer/stripe-connect/authorize/route');
    const res = await POST(makeRequest({ code: 'oauth-code' }));

    expect(res.status).toBe(403);
    expect(authorizeStripeConnectMock).not.toHaveBeenCalled();
  });

  it('binds the Stripe account to the caller org and never to a forged state', async () => {
    authenticateOrganizerMock.mockResolvedValue({
      userId: 'auth-1',
      dbUserId: 'user-1',
      organizationId: 'org-caller',
    });
    authorizeStripeConnectMock.mockResolvedValue({ stripeAccountId: 'acct_123' });

    const { POST } = await import('@/app/api/organizer/stripe-connect/authorize/route');
    const res = await POST(makeRequest({ code: 'oauth-code', state: 'org-attacker' }));

    expect(res.status).toBe(200);
    expect(authorizeStripeConnectMock).toHaveBeenCalledWith({
      code: 'oauth-code',
      organizationId: 'org-caller',
    });
    expect(authorizeStripeConnectMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-attacker' }),
    );
  });
});

describe('POST authorize: Stripe refuses the code', () => {
  it('answers a Dutch 400 with a code instead of a 500', async () => {
    const { StripeConnectError } = await import('@/lib/services/stripe/stripe-connect-service');
    authenticateOrganizerMock.mockResolvedValue({ organizationId: 'org-caller' });
    authorizeStripeConnectMock.mockRejectedValue(
      new StripeConnectError(
        'Koppelen met Stripe is mislukt. Probeer het opnieuw.',
        400,
        'STRIPE_CONNECT_FAILED',
      ),
    );
    const { POST } = await import('@/app/api/organizer/stripe-connect/authorize/route');

    const res = await POST(makeRequest({ code: 'bogus' }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: 'STRIPE_CONNECT_FAILED',
      error: 'Koppelen met Stripe is mislukt. Probeer het opnieuw.',
    });
  });
});
