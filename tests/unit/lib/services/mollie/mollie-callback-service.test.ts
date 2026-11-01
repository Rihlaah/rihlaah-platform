import { beforeEach, describe, expect, it, vi } from 'vitest';

import { completeMollieCallback } from '@/lib/services/mollie/mollie-callback-service';
import { MollieCallbackError } from '@/lib/services/mollie/mollie-connect-errors';

const mocks = vi.hoisted(() => ({
  fetchMollieProfiles: vi.fn(),
}));

vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/payments/mollie/token', () => ({ clearMollieTokenCache: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: async () => ({ error: null }) }),
}));
vi.mock('@/lib/services/mollie/mollie-account-api', () => ({
  fetchMollieProfiles: mocks.fetchMollieProfiles,
  fetchMollieOrganization: async () => ({ id: 'org_m', name: 'Umrah BV' }),
  fetchMollieOnboarding: async () => ({ status: 'needs-data', canReceivePayments: false }),
  fetchMollieMethodStatuses: async () => ({ ideal: 'inactive' }),
}));
vi.mock('@/lib/services/mollie/mollie-connect-config', () => ({
  readMollieOAuthAppConfig: () => ({}),
}));
vi.mock('@/lib/services/mollie/mollie-oauth-client', () => ({
  exchangeAuthorizationCode: async () => ({ accessToken: 'access_1', refreshToken: 'refresh_1' }),
}));
vi.mock('@/lib/services/mollie/mollie-oauth-state', () => ({
  consumeOAuthState: async () => ({ organizationId: 'org_1', createdBy: 'auth_1', flow: 'oauth' }),
}));
vi.mock('@/lib/services/mollie/mollie-connect-organization', () => ({
  loadConnectOrganization: async () => ({
    id: 'org_1',
    slug: 'umrah',
    company_name: 'Umrah BV',
    payment_processor: 'mollie',
  }),
  persistMollieMethods: async () => undefined,
}));

const params = { code: 'c', state: 's', error: null, cookieUserId: 'auth_1' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchMollieProfiles.mockResolvedValue([]);
});

describe('completeMollieCallback without a Mollie profile', () => {
  it('answers no_profile instead of creating a profile', async () => {
    const result = completeMollieCallback(params);

    await expect(result).rejects.toBeInstanceOf(MollieCallbackError);
    await expect(result).rejects.toMatchObject({ reason: 'no_profile' });
  });
});
