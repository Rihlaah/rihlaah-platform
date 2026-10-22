import { PaymentConfigError } from '@/lib/services/payments/types';

// OAuth settings of the Rihlaah Mollie app (setup guide Parts 3-5). Read
// lazily so a missing variable fails the request that needs it, never the
// build; there is no fallback for any of them.

export const MOLLIE_AUTHORIZE_URL = 'https://my.mollie.com/oauth2/authorize';

// Setup guide Part 4: request every scope up front, because adding one later
// forces every connected organization to authorize again.
export const MOLLIE_SCOPES = [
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
].join(' ');

export interface MollieOAuthAppConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new PaymentConfigError(`${name} is not configured`);
  }
  return value;
}

export function readMollieOAuthAppConfig(): MollieOAuthAppConfig {
  return {
    clientId: requireEnv('MOLLIE_CLIENT_ID'),
    clientSecret: requireEnv('MOLLIE_CLIENT_SECRET'),
    redirectUri: requireEnv('MOLLIE_REDIRECT_URI'),
  };
}

export function readMolliePartnerAccessToken(): string {
  return requireEnv('MOLLIE_PARTNER_ACCESS_TOKEN');
}

export function basicClientCredentials(config: MollieOAuthAppConfig): string {
  return Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
}

export function authorizeUrlFor(state: string, config: MollieOAuthAppConfig): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
    scope: MOLLIE_SCOPES,
    response_type: 'code',
    approval_prompt: 'force',
  });
  return `${MOLLIE_AUTHORIZE_URL}?${params.toString()}`;
}

// The Client Link only sends the organiser to the Mollie signup; the OAuth
// parameters appended here make Mollie end that flow at our callback.
export function clientLinkUrlFor(href: string, state: string, clientId: string): string {
  const url = new URL(href);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', MOLLIE_SCOPES);
  url.searchParams.set('approval_prompt', 'force');
  return url.toString();
}
