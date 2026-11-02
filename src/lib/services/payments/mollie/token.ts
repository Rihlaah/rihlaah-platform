import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  MollieAuthError,
  MollieDisconnectedError,
  MollieTransientError,
  PaymentConfigError,
} from '../types';
import { fetchWithTimeout, MOLLIE_API_BASE_URL } from './client';

// Exchanges an organization's stored Mollie refresh token (Supabase Vault,
// read through a service-role RPC) for a one-hour access token. Mollie does
// not rotate the refresh token, so only the access token is cached here —
// per server instance, reused until five minutes before it expires.

const MOLLIE_TOKEN_URL = `${MOLLIE_API_BASE_URL}/oauth2/tokens`;
const REFRESH_MARGIN_MS = 300_000;
const MS_PER_SECOND = 1000;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

interface CachedAccessToken {
  token: string;
  expiresAt: number;
}

interface MollieTokenResponse {
  access_token: string;
  expires_in: number;
}

export interface MollieTokenDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const accessTokenCache = new Map<string, CachedAccessToken>();

export function clearMollieTokenCache(): void {
  accessTokenCache.clear();
}

export async function getMollieAccessToken(
  organizationId: string,
  deps: MollieTokenDeps = {},
): Promise<string> {
  const now = (deps.now ?? Date.now)();
  const cached = accessTokenCache.get(organizationId);
  if (cached && now < cached.expiresAt - REFRESH_MARGIN_MS) {
    return cached.token;
  }
  const refreshToken = await readRefreshToken(organizationId);
  const response = await requestAccessToken(refreshToken, deps.fetchImpl ?? fetch);
  if (!response.ok) {
    throw await toTokenError(response, organizationId);
  }
  const body = (await response.json()) as MollieTokenResponse;
  const expiresAt = now + body.expires_in * MS_PER_SECOND;
  accessTokenCache.set(organizationId, { token: body.access_token, expiresAt });
  return body.access_token;
}

async function readRefreshToken(organizationId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_mollie_get_refresh_token', {
    p_org: organizationId,
  });
  if (error) {
    throw new Error(`rpc_mollie_get_refresh_token failed: ${error.message}`);
  }
  if (!data) {
    throw new MollieDisconnectedError('not_connected');
  }
  return data as string;
}

function readClientCredentials(): string {
  const clientId = process.env.MOLLIE_CLIENT_ID;
  const clientSecret = process.env.MOLLIE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new PaymentConfigError('MOLLIE_CLIENT_ID / MOLLIE_CLIENT_SECRET are not configured');
  }
  return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
}

function requestAccessToken(refreshToken: string, fetchImpl: typeof fetch): Promise<Response> {
  return fetchWithTimeout(fetchImpl, MOLLIE_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${readClientCredentials()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
}

async function readOAuthError(response: Response): Promise<string | undefined> {
  try {
    return ((await response.json()) as { error?: string }).error;
  } catch {
    return undefined;
  }
}

async function toTokenError(response: Response, organizationId: string): Promise<Error> {
  if (
    response.status === HTTP_BAD_REQUEST &&
    (await readOAuthError(response)) === 'invalid_grant'
  ) {
    await disconnectOrganization(organizationId);
    return new MollieDisconnectedError('invalid_grant');
  }
  if (response.status === HTTP_TOO_MANY_REQUESTS || response.status >= HTTP_SERVER_ERROR) {
    return new MollieTransientError(`Mollie token endpoint unavailable (${response.status})`);
  }
  if (response.status === HTTP_UNAUTHORIZED) {
    return new MollieAuthError('Mollie rejected the client credentials (401)');
  }
  return new MollieAuthError(`Mollie token request failed (${response.status})`);
}

async function disconnectOrganization(organizationId: string): Promise<void> {
  accessTokenCache.delete(organizationId);
  const { error } = await getSupabaseAdmin().rpc('rpc_mollie_disconnect', {
    p_org: organizationId,
    p_reason: 'invalid_grant',
  });
  if (error) {
    console.error('[mollie/token] rpc_mollie_disconnect failed:', error.message);
  }
}
