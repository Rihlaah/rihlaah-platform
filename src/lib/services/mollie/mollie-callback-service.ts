import { sendAlert } from '@/lib/monitoring/alert';
import { clearMollieTokenCache } from '@/lib/services/payments/mollie/token';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  createMollieProfile,
  fetchMollieMethodStatuses,
  fetchMollieOnboarding,
  fetchMollieOrganization,
  fetchMollieProfiles,
} from './mollie-account-api';
import { readMollieOAuthAppConfig } from './mollie-connect-config';
import { MollieCallbackError } from './mollie-connect-errors';
import {
  loadConnectOrganization,
  loadProfileContact,
  persistMollieMethods,
} from './mollie-connect-organization';
import { exchangeAuthorizationCode } from './mollie-oauth-client';
import { consumeOAuthState } from './mollie-oauth-state';
import { toMolliePhone } from './mollie-phone';
import { selectMollieProfile } from './mollie-profile-selection';

import type {
  MollieMethodStatuses,
  MollieOnboarding,
  MollieOrganizationInfo,
} from './mollie-account-api';
import type { ConnectOrganization } from './mollie-connect-organization';
import type { MollieTokenPair } from './mollie-oauth-client';
import type { ConsumedOAuthState } from './mollie-oauth-state';

// The end of both connect flows (plan v3 §2.1/§2.2): Mollie redirects the
// organiser's browser here with `code` and `state`. Every failure becomes a
// MollieCallbackError whose short `reason` goes on the redirect.

export interface MollieCallbackParams {
  code: string | null;
  state: string | null;
  error: string | null;
  cookieUserId: string | null;
}

interface MollieConnection {
  organization: MollieOrganizationInfo;
  profileId: string;
  onboarding: MollieOnboarding;
  methods: MollieMethodStatuses;
}

async function step<T>(reason: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw error instanceof MollieCallbackError ? error : new MollieCallbackError(reason, error);
  }
}

async function consumeStateFor(params: MollieCallbackParams): Promise<ConsumedOAuthState> {
  if (!params.state) {
    throw new MollieCallbackError('state');
  }
  if (params.error) {
    throw new MollieCallbackError('denied');
  }
  const consumed = await step('state', () => consumeOAuthState(params.state as string));
  if (!consumed) {
    throw new MollieCallbackError('state');
  }
  if (!params.cookieUserId || params.cookieUserId !== consumed.createdBy) {
    throw new MollieCallbackError('user');
  }
  return consumed;
}

function exchangeCode(code: string | null): Promise<MollieTokenPair> {
  if (!code) {
    throw new MollieCallbackError('code');
  }
  return step('exchange', () => exchangeAuthorizationCode(code, readMollieOAuthAppConfig()));
}

function alertAmbiguousProfile(organizationId: string, profileId: string): void {
  void sendAlert({
    severity: 'P3',
    eventKey: 'api.organizer.mollie-connect.callback.profile-ambiguous',
    title: 'Mollie account has several website profiles; picked one without a website match',
    organizationId,
    context: { profileId },
  });
}

interface ProfileOwner {
  organization: ConnectOrganization;
  createdBy: string;
}

function publicSiteUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || 'https://app.rihlaah.com';
}

// Mollie needs a website profile to create payments on. A new account has none,
// so one is created from the organiser's details; if that is not possible the
// organiser is told to add one in Mollie (reason `no_profile`).
async function createMissingProfile(accessToken: string, owner: ProfileOwner): Promise<string> {
  const contact = await loadProfileContact(owner.organization.id, owner.createdBy);
  const phone = contact?.mobile ? toMolliePhone(contact.mobile) : null;
  if (!contact?.email || !phone) {
    throw new MollieCallbackError('no_profile');
  }
  try {
    const created = await createMollieProfile(accessToken, {
      name: owner.organization.company_name || 'Rihlaah',
      website: publicSiteUrl(),
      email: contact.email,
      phone,
    });
    return created.id;
  } catch (error) {
    throw new MollieCallbackError('no_profile', error);
  }
}

async function chooseProfileId(accessToken: string, owner: ProfileOwner): Promise<string> {
  const choice = selectMollieProfile(
    await fetchMollieProfiles(accessToken),
    owner.organization.slug,
  );
  if (!choice.profile) {
    return createMissingProfile(accessToken, owner);
  }
  if (choice.ambiguous) {
    alertAmbiguousProfile(owner.organization.id, choice.profile.id);
  }
  return choice.profile.id;
}

async function readConnection(accessToken: string, owner: ProfileOwner): Promise<MollieConnection> {
  const [mollieOrganization, onboarding, profileId] = await Promise.all([
    fetchMollieOrganization(accessToken),
    fetchMollieOnboarding(accessToken),
    chooseProfileId(accessToken, owner),
  ]);
  const methods = await fetchMollieMethodStatuses(accessToken, profileId);
  return { organization: mollieOrganization, profileId, onboarding, methods };
}

async function storeConnection(
  organizationId: string,
  refreshToken: string,
  connection: MollieConnection,
): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc('rpc_mollie_store_connection', {
    p_org: organizationId,
    p_refresh_token: refreshToken,
    p_org_id: connection.organization.id,
    p_org_name: connection.organization.name,
    p_profile_id: connection.profileId,
    p_onboarding: connection.onboarding.status,
    p_can_receive: connection.onboarding.canReceivePayments,
  });
  if (error) {
    throw new Error(`rpc_mollie_store_connection failed: ${error.message}`);
  }
  await persistMollieMethods(organizationId, connection.methods);
}

function assertStillOnMollie(organization: ConnectOrganization): void {
  if (organization.payment_processor !== 'mollie') {
    throw new MollieCallbackError('processor');
  }
}

export async function completeMollieCallback(
  params: MollieCallbackParams,
): Promise<{ organizationId: string }> {
  const consumed = await consumeStateFor(params);
  const tokens = await exchangeCode(params.code);
  const organization = await step('organization', () =>
    loadConnectOrganization(consumed.organizationId),
  );
  assertStillOnMollie(organization);
  const connection = await step('mollie', () =>
    readConnection(tokens.accessToken, { organization, createdBy: consumed.createdBy }),
  );
  await step('store', () => storeConnection(organization.id, tokens.refreshToken, connection));
  clearMollieTokenCache();
  return { organizationId: organization.id };
}
