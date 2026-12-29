import Stripe from 'stripe';

import { createCookieUserClientFor, resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export const STRIPE_CONNECT_FAILED_MESSAGE = 'Koppelen met Stripe is mislukt. Probeer het opnieuw.';

export class StripeConnectError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string = 'STRIPE_CONNECT_ERROR',
  ) {
    super(message);
    this.name = 'StripeConnectError';
  }
}

function createStripeClient(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new StripeConnectError(
      'Stripe configuration error - STRIPE_SECRET_KEY missing',
      HTTP_INTERNAL_SERVER_ERROR,
    );
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-08-26.dahlia',
  });
}

interface AuthorizeParams {
  code: string;
  organizationId: string;
}

interface AuthorizeResult {
  stripeAccountId: string;
}

async function verifyOrganizationExists(organizationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .single();

  if (error) {
    throw new StripeConnectError(
      await serverMessage('errors.organizationNotFound'),
      HTTP_NOT_FOUND,
    );
  }
}

async function saveStripeAccountId(params: {
  organizationId: string;
  stripeAccountId: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('organizations')
    .update({ stripe_account_id: params.stripeAccountId })
    .eq('id', params.organizationId);

  if (error) {
    throw new StripeConnectError('Failed to save Stripe account ID', HTTP_INTERNAL_SERVER_ERROR);
  }
}

// Stripe refuses an expired, reused or made-up code. That is the organizer's
// retry, not a server fault: log Stripe's reason, answer a Dutch 400.
async function exchangeOAuthCode(stripe: Stripe, code: string) {
  try {
    return await stripe.oauth.token({ grant_type: 'authorization_code', code });
  } catch (error) {
    console.error('[stripe-connect] oauth token exchange failed', error);
    throw new StripeConnectError(
      STRIPE_CONNECT_FAILED_MESSAGE,
      HTTP_BAD_REQUEST,
      'STRIPE_CONNECT_FAILED',
    );
  }
}

export async function authorizeStripeConnect(params: AuthorizeParams): Promise<AuthorizeResult> {
  if (!params.code) {
    throw new StripeConnectError('Missing required parameter: code', HTTP_BAD_REQUEST);
  }

  const stripe = createStripeClient();

  const tokenResponse = await exchangeOAuthCode(stripe, params.code);

  if (!tokenResponse.stripe_user_id) {
    throw new StripeConnectError(
      'Failed to retrieve Stripe account ID from OAuth response',
      HTTP_INTERNAL_SERVER_ERROR,
    );
  }

  const connectedAccountId = tokenResponse.stripe_user_id;

  await verifyOrganizationExists(params.organizationId);
  await saveStripeAccountId({
    organizationId: params.organizationId,
    stripeAccountId: connectedAccountId,
  });

  return { stripeAccountId: connectedAccountId };
}

interface OnboardUserContext {
  authUserId: string;
  email: string | undefined;
}

interface OnboardUrlResult {
  url: string;
  expiresAt: number;
}

async function fetchUserOrganization(
  authUserId: string,
  requestedOrganizationId?: string | null,
): Promise<{
  organizationId: string;
  actorId: string | null;
}> {
  const userClient = await createCookieUserClientFor(authUserId);
  const caller = await resolveOrganizerCaller(userClient, authUserId, requestedOrganizationId);

  if (!caller) {
    throw new StripeConnectError(await serverMessage('access.userNotFound'), HTTP_UNAUTHORIZED);
  }

  if (!canActAsOrganizer(caller.roles)) {
    throw new StripeConnectError(await serverMessage('access.organizerRequired'), HTTP_FORBIDDEN);
  }

  if (!caller.organizationId) {
    throw new StripeConnectError(await serverMessage('access.noOrganization'), HTTP_BAD_REQUEST);
  }

  if (requestedOrganizationId && requestedOrganizationId !== caller.organizationId) {
    throw new StripeConnectError(await serverMessage('access.organizerRequired'), HTTP_FORBIDDEN);
  }

  return { organizationId: caller.organizationId, actorId: caller.actorId };
}

function buildAccountMetadata(
  organizationId: string,
  userContext: OnboardUserContext | null,
): Record<string, string> {
  if (!userContext) {
    return { organization_id: organizationId };
  }
  return { organization_id: organizationId, user_id: userContext.authUserId };
}

async function getOrCreateStripeAccount(params: {
  organizationId: string;
  /** Null when an admin acts through an org grant: never put the admin on the account. */
  userContext: OnboardUserContext | null;
  stripe: Stripe;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data: organization, error } = await supabase
    .from('organizations')
    .select('stripe_account_id')
    .eq('id', params.organizationId)
    .single();

  if (error) {
    throw new StripeConnectError('Failed to fetch organization', HTTP_INTERNAL_SERVER_ERROR);
  }

  if (organization?.stripe_account_id) {
    return organization.stripe_account_id;
  }

  const account = await params.stripe.accounts.create({
    type: 'standard',
    country: 'NL',
    email: params.userContext?.email ?? undefined,
    metadata: buildAccountMetadata(params.organizationId, params.userContext),
  });

  await saveStripeAccountId({
    organizationId: params.organizationId,
    stripeAccountId: account.id,
  });

  return account.id;
}

function buildOnboardingUrls(params: { baseUrl: string; organizationId: string }): {
  returnUrl: string;
  refreshUrl: string;
} {
  const base = `${params.baseUrl}/dashboard/organisator/mijn-organisatie`;
  return {
    returnUrl: `${base}?stripe_connect=success&state=${params.organizationId}`,
    refreshUrl: `${base}?stripe_connect=refresh&state=${params.organizationId}`,
  };
}

export async function generateOnboardUrl(params: {
  userContext: OnboardUserContext;
  /** The company on screen; an organizer of several companies needs it (card #818). */
  requestedOrganizationId?: string | null;
  baseUrl: string;
}): Promise<OnboardUrlResult> {
  const stripe = createStripeClient();

  const { organizationId, actorId } = await fetchUserOrganization(
    params.userContext.authUserId,
    params.requestedOrganizationId,
  );

  const connectedAccountId = await getOrCreateStripeAccount({
    organizationId,
    userContext: actorId === null ? null : params.userContext,
    stripe,
  });

  const { returnUrl, refreshUrl } = buildOnboardingUrls({
    baseUrl: params.baseUrl,
    organizationId,
  });

  const accountLink = await stripe.accountLinks.create({
    account: connectedAccountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: 'account_onboarding',
  });

  return {
    url: accountLink.url,
    expiresAt: accountLink.expires_at,
  };
}
