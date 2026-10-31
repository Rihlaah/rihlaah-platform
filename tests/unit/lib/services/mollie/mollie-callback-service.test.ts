import { beforeEach, describe, expect, it, vi } from 'vitest';

import { completeMollieCallback } from '@/lib/services/mollie/mollie-callback-service';
import { MollieCallbackError } from '@/lib/services/mollie/mollie-connect-errors';

const mocks = vi.hoisted(() => ({
  fetchMollieProfiles: vi.fn(),
  createMollieProfile: vi.fn(),
  loadProfileContact: vi.fn(),
}));

vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/payments/mollie/token', () => ({ clearMollieTokenCache: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: async () => ({ error: null }) }),
}));
vi.mock('@/lib/services/mollie/mollie-account-api', () => ({
  fetchMollieProfiles: mocks.fetchMollieProfiles,
  createMollieProfile: mocks.createMollieProfile,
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
  loadProfileContact: mocks.loadProfileContact,
  persistMollieMethods: async () => undefined,
}));

const params = { code: 'c', state: 's', error: null, cookieUserId: 'auth_1' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchMollieProfiles.mockResolvedValue([]);
});

describe('completeMollieCallback without a Mollie profile', () => {
  it('creates a profile from the organiser contact details', async () => {
    mocks.loadProfileContact.mockResolvedValue({
      contact_email: 'a@a.nl',
      contact_mobile: '0612345678',
      email: null,
      mobile: null,
      phone: null,
    });
    mocks.createMollieProfile.mockResolvedValue({ id: 'pfl_new' });

    await expect(completeMollieCallback(params)).resolves.toEqual({ organizationId: 'org_1' });
    expect(mocks.createMollieProfile).toHaveBeenCalledWith(
      'access_1',
      expect.objectContaining({ name: 'Umrah BV', email: 'a@a.nl', phone: '+31612345678' }),
    );
  });

  it('answers no_profile when the organiser has no mobile number', async () => {
    mocks.loadProfileContact.mockResolvedValue({
      contact_email: 'a@a.nl',
      contact_mobile: null,
      email: null,
      mobile: null,
      phone: null,
    });

    await expect(completeMollieCallback(params)).rejects.toMatchObject({ reason: 'no_profile' });
    expect(mocks.createMollieProfile).not.toHaveBeenCalled();
  });

  it('answers no_profile when Mollie refuses the new profile', async () => {
    mocks.loadProfileContact.mockResolvedValue({
      contact_email: 'a@a.nl',
      contact_mobile: '0612345678',
      email: null,
      mobile: null,
      phone: null,
    });
    mocks.createMollieProfile.mockRejectedValue(new Error('422'));

    const result = completeMollieCallback(params);
    await expect(result).rejects.toBeInstanceOf(MollieCallbackError);
    await expect(result).rejects.toMatchObject({ reason: 'no_profile' });
  });
});
