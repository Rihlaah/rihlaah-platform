import { fetchWithTimeout, MOLLIE_API_BASE_URL } from '@/lib/services/payments/mollie/client';
import { MollieAuthError, MollieTransientError } from '@/lib/services/payments/types';

import { basicClientCredentials } from './mollie-connect-config';

import type { MollieOAuthAppConfig } from './mollie-connect-config';

// The two calls to Mollie's OAuth token endpoint the connect flow makes with
// the app's own client credentials: exchanging the authorization code (valid
// for only 30 seconds) and revoking the refresh token on disconnect.

const MOLLIE_TOKEN_URL = `${MOLLIE_API_BASE_URL}/oauth2/tokens`;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

export interface MollieTokenPair {
  accessToken: string;
  refreshToken: string;
}

interface TokenResponseBody {
  access_token?: string;
  refresh_token?: string;
}

interface TokenRequest {
  method: 'POST' | 'DELETE';
  form: Record<string, string>;
}

function tokenRequest(
  config: MollieOAuthAppConfig,
  { method, form }: TokenRequest,
  fetchImpl: typeof fetch,
): Promise<Response> {
  return fetchWithTimeout(fetchImpl, MOLLIE_TOKEN_URL, {
    method,
    headers: {
      Authorization: `Basic ${basicClientCredentials(config)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(form),
  });
}

function isTransientStatus(status: number): boolean {
  return status === HTTP_TOO_MANY_REQUESTS || status >= HTTP_SERVER_ERROR;
}

export async function exchangeAuthorizationCode(
  code: string,
  config: MollieOAuthAppConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<MollieTokenPair> {
  const response = await tokenRequest(
    config,
    {
      method: 'POST',
      form: { grant_type: 'authorization_code', code, redirect_uri: config.redirectUri },
    },
    fetchImpl,
  );
  if (!response.ok) {
    throw isTransientStatus(response.status)
      ? new MollieTransientError(`Mollie token endpoint unavailable (${response.status})`)
      : new MollieAuthError(`Mollie code exchange failed (${response.status})`);
  }
  const body = (await response.json()) as TokenResponseBody;
  if (!body.access_token || !body.refresh_token) {
    throw new MollieAuthError('Mollie code exchange returned no tokens');
  }
  return { accessToken: body.access_token, refreshToken: body.refresh_token };
}

export type MollieRevokeResult =
  { revoked: true } | { revoked: false; status: number; error: string | null };

interface OAuthErrorBody {
  error?: unknown;
  error_description?: unknown;
}

function describeOAuthError(body: OAuthErrorBody): string | null {
  const parts = [body.error, body.error_description].filter(
    (part): part is string => typeof part === 'string' && part.length > 0,
  );
  return parts.length > 0 ? parts.join(': ') : null;
}

// Reads Mollie's `{ error, error_description }` body; anything else is null.
async function readOAuthError(response: Response): Promise<string | null> {
  try {
    return describeOAuthError((await response.json()) as OAuthErrorBody);
  } catch {
    return null;
  }
}

// A 4xx means Mollie refused the revoke (e.g. the token is already gone):
// the disconnect goes ahead and the caller reports it. Only an outage stops it.
export async function revokeRefreshToken(
  refreshToken: string,
  config: MollieOAuthAppConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<MollieRevokeResult> {
  const response = await tokenRequest(
    config,
    { method: 'DELETE', form: { token: refreshToken, token_type_hint: 'refresh_token' } },
    fetchImpl,
  );
  if (isTransientStatus(response.status)) {
    throw new MollieTransientError(`Mollie token revoke unavailable (${response.status})`);
  }
  if (response.ok) {
    return { revoked: true };
  }
  const error = await readOAuthError(response);
  console.warn(`[mollie-connect] token revoke answered ${response.status}; disconnecting anyway`);
  return { revoked: false, status: response.status, error };
}
