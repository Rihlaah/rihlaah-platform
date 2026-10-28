import { sendAlert } from '@/lib/monitoring/alert';
import { mollieFetch } from '@/lib/services/payments/mollie/client';
import { clearMollieTokenCache, getMollieAccessToken } from '@/lib/services/payments/mollie/token';
import {
  MollieAuthError,
  MollieDisconnectedError,
  MollieValidationError,
} from '@/lib/services/payments/types';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  enableMollieMethod,
  fetchMollieMethodStatuses,
  fetchMollieOnboarding,
  PILOT_MOLLIE_METHODS,
} from './mollie-account-api';
import {
  authorizeUrlFor,
  clientLinkUrlFor,
  readMollieOAuthAppConfig,
  readMolliePartnerAccessToken,
} from './mollie-connect-config';
import { MollieConnectError } from './mollie-connect-errors';
import {
  isMollieConnected,
  loadConnectOrganization,
  loadMollieOrganization,
  persistMollieAccountStatus,
} from './mollie-connect-organization';
import { revokeRefreshToken } from './mollie-oauth-client';
import { createOAuthState } from './mollie-oauth-state';

import type { ConnectOrganization } from './mollie-connect-organization';
import type { MollieRevokeResult } from './mollie-oauth-client';
import type { MollieOnboardingStatus } from '@/lib/types';

// The organiser side of connecting a Mollie account (plan v3 §2.1, §2.2,
// §4 Card 11). Every function takes the caller resolved by
// authenticateOrganizer; the organization is never taken from the request.

const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;

export const CLIENT_LINK_REFUSED_MESSAGE =
  'Mollie kon het account niet aanmaken met deze gegevens. Controleer de bedrijfsgegevens of koppel een bestaand Mollie-account.';
export const CLIENT_LINK_UNAVAILABLE_MESSAGE =
  'Een Mollie-account aanmaken is op dit moment niet mogelijk. Koppel een bestaand Mollie-account of neem contact op met Rihlaah.';

export interface MollieConnectCaller {
  organizationId: string;
  /** auth.users id: stored on the state and compared on the callback. */
  userId: string;
  /** public.users id: the organiser whose name and email go on a Client Link. */
  dbUserId: string;
}

export interface MollieConnectStatus {
  connected: boolean;
  organizationName: string | null;
  profileId: string | null;
  onboardingStatus: MollieOnboardingStatus | null;
  canReceivePayments: boolean;
  methods: Record<string, string>;
  connectedAt: string | null;
  disconnectedReason: string | null;
  dashboardUrl?: string | null;
}

interface ClientLinkOwner {
  email: string;
  first_name: string | null;
  last_name: string | null;
}

interface ClientLinkResponse {
  id: string;
  _links?: { clientLink?: { href?: string } };
}

export async function startOAuthConnect(caller: MollieConnectCaller): Promise<{ url: string }> {
  const config = readMollieOAuthAppConfig();
  await loadMollieOrganization(caller.organizationId);
  const state = await createOAuthState({
    organizationId: caller.organizationId,
    userId: caller.userId,
    flow: 'oauth',
  });
  return { url: authorizeUrlFor(state, config) };
}

async function loadClientLinkOwner(dbUserId: string): Promise<ClientLinkOwner> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('email, first_name, last_name')
    .eq('id', dbUserId)
    .maybeSingle<ClientLinkOwner>();
  if (error) {
    throw new Error(`users select failed: ${error.message}`);
  }
  if (!data?.email) {
    throw new MollieConnectError('Gebruiker niet gevonden', HTTP_NOT_FOUND);
  }
  return data;
}

function buildClientLinkRequest(owner: ClientLinkOwner, organization: ConnectOrganization) {
  return {
    owner: {
      email: owner.email,
      givenName: owner.first_name ?? '',
      familyName: owner.last_name ?? '',
      locale: 'nl_NL',
    },
    name: organization.company_name ?? '',
    address: { country: 'NL' },
  };
}

// Logs what Mollie answered to a refused request. Server-side only: the
// organiser never sees Mollie's status, title or detail.
async function loggingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (!response.ok) {
    const body = await response.clone().text();
    console.error(`[mollie-connect/client-link] Mollie answered ${response.status}`, body);
  }
  return response;
}

function toClientLinkConnectError(error: unknown): unknown {
  if (error instanceof MollieValidationError) {
    return new MollieConnectError(CLIENT_LINK_REFUSED_MESSAGE, HTTP_BAD_REQUEST);
  }
  if (error instanceof MollieAuthError) {
    return new MollieConnectError(CLIENT_LINK_UNAVAILABLE_MESSAGE, HTTP_CONFLICT);
  }
  return error;
}

async function createClientLink(partnerToken: string, body: unknown): Promise<string> {
  try {
    const link = await mollieFetch<ClientLinkResponse>('/v2/client-links', {
      token: partnerToken,
      method: 'POST',
      body,
      fetchImpl: loggingFetch,
    });
    const href = link._links?.clientLink?.href;
    if (!href) {
      throw new Error('Mollie client link response has no clientLink href');
    }
    return href;
  } catch (error) {
    throw toClientLinkConnectError(error);
  }
}

export async function startClientLinkConnect(
  caller: MollieConnectCaller,
): Promise<{ url: string }> {
  const config = readMollieOAuthAppConfig();
  const partnerToken = readMolliePartnerAccessToken();
  const organization = await loadMollieOrganization(caller.organizationId);
  const owner = await loadClientLinkOwner(caller.dbUserId);
  const state = await createOAuthState({
    organizationId: caller.organizationId,
    userId: caller.userId,
    flow: 'client_link',
  });
  const href = await createClientLink(partnerToken, buildClientLinkRequest(owner, organization));
  return { url: clientLinkUrlFor(href, state, config.clientId) };
}

function statusFromOrganization(organization: ConnectOrganization): MollieConnectStatus {
  return {
    connected: isMollieConnected(organization),
    organizationName: organization.mollie_organization_name,
    profileId: organization.mollie_profile_id,
    onboardingStatus: organization.mollie_onboarding_status,
    canReceivePayments: organization.mollie_can_receive_payments === true,
    methods: organization.mollie_methods ?? {},
    connectedAt: organization.mollie_connected_at,
    disconnectedReason: organization.mollie_disconnected_reason,
  };
}

function disconnectedStatus(reason: string): MollieConnectStatus {
  return {
    connected: false,
    organizationName: null,
    profileId: null,
    onboardingStatus: null,
    canReceivePayments: false,
    methods: {},
    connectedAt: null,
    disconnectedReason: reason,
  };
}

// Reads onboarding and method statuses from Mollie and stores them. A token
// Mollie no longer accepts means the organization was disconnected (the
// token module already recorded that): report it, store nothing.
async function readFreshStatus(organization: ConnectOrganization): Promise<MollieConnectStatus> {
  try {
    const token = await getMollieAccessToken(organization.id);
    const profileId = organization.mollie_profile_id as string;
    const [onboarding, methods] = await Promise.all([
      fetchMollieOnboarding(token),
      fetchMollieMethodStatuses(token, profileId),
    ]);
    const account = {
      onboardingStatus: onboarding.status,
      canReceivePayments: onboarding.canReceivePayments,
      methods,
    };
    await persistMollieAccountStatus(organization.id, account);
    return {
      ...statusFromOrganization(organization),
      ...account,
      dashboardUrl: onboarding.dashboardUrl,
    };
  } catch (error) {
    if (error instanceof MollieDisconnectedError) {
      return disconnectedStatus(error.reason);
    }
    throw error;
  }
}

export async function refreshMollieStatus(
  caller: MollieConnectCaller,
): Promise<MollieConnectStatus> {
  const organization = await loadMollieOrganization(caller.organizationId);
  if (!isMollieConnected(organization)) {
    return statusFromOrganization(organization);
  }
  return readFreshStatus(organization);
}

function requireConnected(organization: ConnectOrganization): string {
  if (!isMollieConnected(organization)) {
    throw new MollieConnectError('Mollie is nog niet gekoppeld', HTTP_CONFLICT);
  }
  return organization.mollie_profile_id as string;
}

async function enablePilotMethods(organizationId: string, profileId: string): Promise<void> {
  try {
    const token = await getMollieAccessToken(organizationId);
    for (const method of PILOT_MOLLIE_METHODS) {
      await enableMollieMethod({ token, profileId, method });
    }
  } catch (error) {
    if (error instanceof MollieDisconnectedError) {
      throw new MollieConnectError('De koppeling met Mollie is verbroken', HTTP_CONFLICT);
    }
    throw error;
  }
}

export async function activateMollieMethods(
  caller: MollieConnectCaller,
): Promise<{ methods: Record<string, string> }> {
  const organization = await loadMollieOrganization(caller.organizationId);
  await enablePilotMethods(organization.id, requireConnected(organization));
  const status = await readFreshStatus(organization);
  return { methods: status.methods };
}

async function readStoredRefreshToken(organizationId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_mollie_get_refresh_token', {
    p_org: organizationId,
  });
  if (error) {
    throw new Error(`rpc_mollie_get_refresh_token failed: ${error.message}`);
  }
  return (data as string | null) ?? null;
}

export interface MollieDisconnectResult {
  connected: false;
  /** null when no refresh token was stored, so there was nothing to revoke. */
  revoked: boolean | null;
}

function reportRevokeFailure(
  organizationId: string,
  result: Extract<MollieRevokeResult, { revoked: false }>,
): void {
  console.error(
    `[mollie-connect] revoke-failed org=${organizationId} status=${result.status}`,
    result.error ?? '',
  );
  void sendAlert({
    severity: 'P2',
    eventKey: 'mollie-connect.revoke-failed',
    title: `Mollie token revoke refused (${result.status}) on disconnect`,
    organizationId,
    context: { status: result.status, error: result.error },
  });
}

// Revokes the stored refresh token. A refused revoke is reported but never
// blocks the disconnect.
async function revokeStoredToken(organizationId: string): Promise<boolean | null> {
  const refreshToken = await readStoredRefreshToken(organizationId);
  if (!refreshToken) {
    return null;
  }
  const result = await revokeRefreshToken(refreshToken, readMollieOAuthAppConfig());
  if (!result.revoked) {
    reportRevokeFailure(organizationId, result);
  }
  return result.revoked;
}

export async function disconnectMollie(
  caller: MollieConnectCaller,
): Promise<MollieDisconnectResult> {
  const organization = await loadConnectOrganization(caller.organizationId);
  const revoked = await revokeStoredToken(organization.id);
  const { error } = await getSupabaseAdmin().rpc('rpc_mollie_disconnect', {
    p_org: organization.id,
    p_reason: 'organiser',
  });
  if (error) {
    throw new Error(`rpc_mollie_disconnect failed: ${error.message}`);
  }
  clearMollieTokenCache();
  return { connected: false, revoked };
}
