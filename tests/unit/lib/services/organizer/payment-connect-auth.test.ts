import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { OrganizerForbiddenError } from '@/lib/services/organizer/organizer-service-errors';

import { GET as getStripeStatus } from '@/app/api/organizer/stripe-connect/status/route';

const mocks = vi.hoisted(() => ({ authenticateOrganizer: vi.fn(), refreshStatus: vi.fn() }));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/services/stripe/stripe-status-service', () => ({
  refreshStripeConnectionStatus: mocks.refreshStatus,
}));

function connectRequest(): NextRequest {
  return new NextRequest('https://preview.test/api/organizer/connect', {
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-b' },
  });
}

const HTTP_FORBIDDEN = 403;
const EXPECTED_CALL = ['Bearer token', 'org-b', { refuseAmbiguousOrganization: true }];

beforeEach(() => {
  mocks.authenticateOrganizer.mockReset().mockResolvedValue({ organizationId: 'org-b' });
  mocks.refreshStatus.mockReset().mockResolvedValue({ state: 'connected' });
});

describe('payment connect routes (card #818)', () => {
  it('Stripe acts for the company the page shows', async () => {
    await getStripeStatus(connectRequest());

    expect(mocks.authenticateOrganizer).toHaveBeenCalledWith(...EXPECTED_CALL);
    expect(mocks.refreshStatus).toHaveBeenCalledWith('org-b');
  });

  it('Mollie acts for the company the page shows', async () => {
    await handleMollieConnectRequest(connectRequest(), 'status', async (caller) => caller);

    expect(mocks.authenticateOrganizer).toHaveBeenCalledWith(...EXPECTED_CALL);
  });

  it('a refused caller changes nothing', async () => {
    mocks.authenticateOrganizer.mockRejectedValue(new OrganizerForbiddenError('no'));
    const run = vi.fn();

    const response = await handleMollieConnectRequest(connectRequest(), 'disconnect', run);

    expect(response.status).toBe(HTTP_FORBIDDEN);
    expect(run).not.toHaveBeenCalled();
  });
});
