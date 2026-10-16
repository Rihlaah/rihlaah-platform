import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  authorizeUrlFor,
  clientLinkUrlFor,
  MOLLIE_SCOPES,
  readMollieOAuthAppConfig,
  readMolliePartnerAccessToken,
} from '@/lib/services/mollie/mollie-connect-config';
import { PaymentConfigError } from '@/lib/services/payments/types';

const CONFIG = {
  clientId: 'app_client',
  clientSecret: 'secret',
  redirectUri: 'https://test.app.rihlaah.com/api/organizer/mollie-connect/callback',
};

const ENV_KEYS = [
  'MOLLIE_CLIENT_ID',
  'MOLLIE_CLIENT_SECRET',
  'MOLLIE_REDIRECT_URI',
  'MOLLIE_PARTNER_ACCESS_TOKEN',
];

beforeEach(() => {
  process.env.MOLLIE_CLIENT_ID = CONFIG.clientId;
  process.env.MOLLIE_CLIENT_SECRET = CONFIG.clientSecret;
  process.env.MOLLIE_REDIRECT_URI = CONFIG.redirectUri;
  process.env.MOLLIE_PARTNER_ACCESS_TOKEN = 'access_partner';
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

describe('authorizeUrlFor', () => {
  it('builds the Mollie authorize URL with every OAuth parameter', () => {
    const url = new URL(authorizeUrlFor('state-1', CONFIG));

    expect(`${url.origin}${url.pathname}`).toBe('https://my.mollie.com/oauth2/authorize');
    expect(url.searchParams.get('client_id')).toBe('app_client');
    expect(url.searchParams.get('redirect_uri')).toBe(CONFIG.redirectUri);
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('approval_prompt')).toBe('force');
    expect(url.searchParams.get('scope')).toBe(MOLLIE_SCOPES);
  });

  it('requests the full fixed scope list', () => {
    expect(MOLLIE_SCOPES.split(' ')).toEqual([
      'payments.read',
      'payments.write',
      'refunds.read',
      'refunds.write',
      'profiles.read',
      'profiles.write',
      'onboarding.read',
      'onboarding.write',
      'organizations.read',
      'balances.read',
      'settlements.read',
    ]);
  });
});

describe('clientLinkUrlFor', () => {
  it('appends the OAuth parameters to the Client Link', () => {
    const url = new URL(
      clientLinkUrlFor('https://my.mollie.com/dashboard/client-link/cl_abc', 'state-2', 'app_x'),
    );

    expect(url.pathname).toBe('/dashboard/client-link/cl_abc');
    expect(url.searchParams.get('client_id')).toBe('app_x');
    expect(url.searchParams.get('state')).toBe('state-2');
    expect(url.searchParams.get('scope')).toBe(MOLLIE_SCOPES);
    expect(url.searchParams.get('approval_prompt')).toBe('force');
  });
});

describe('config readers', () => {
  it('reads the OAuth app settings from the environment', () => {
    expect(readMollieOAuthAppConfig()).toEqual(CONFIG);
    expect(readMolliePartnerAccessToken()).toBe('access_partner');
  });

  it.each(['MOLLIE_CLIENT_ID', 'MOLLIE_CLIENT_SECRET', 'MOLLIE_REDIRECT_URI'])(
    'throws when %s is missing',
    (key) => {
      delete process.env[key];
      expect(() => readMollieOAuthAppConfig()).toThrow(PaymentConfigError);
    },
  );

  it('throws when the partner access token is missing', () => {
    delete process.env.MOLLIE_PARTNER_ACCESS_TOKEN;
    expect(() => readMolliePartnerAccessToken()).toThrow(PaymentConfigError);
  });
});
