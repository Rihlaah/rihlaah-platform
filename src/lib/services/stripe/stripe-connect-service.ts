import Stripe from 'stripe';

import { hasAnyRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export class StripeConnectError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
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
    apiVersion: '2026-07-29.dahlia',
  });
}

interface AuthorizeParams {
  code: string;
  state: string | null;
}

interface AuthorizeResult {
  stripeAccountId: string;
}

async function resolveOrganizationId(params: {
  state: string | null;
  connectedAccountId: string;
  stripe: Stripe;
}): Promise<string> {
  if (params.state) {
    return params.state;
  }

  const account = await params.stripe.accounts.retrieve(params.connectedAccountId);
  const organizationId = account.metadata?.organization_id;

  if (!organizationId) {
    throw new StripeConnectError(
      'Could not determine organization_id. Please provide state parameter.',
      HTTP_BAD_REQUEST,
    );
  }

  return organizationId;
}

async function verifyOrganizationExists(organizationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .single();

  if (error) {
    throw new StripeConnectError('Organization not found', HTTP_NOT_FOUND);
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

export async function authorizeStripeConnect(params: AuthorizeParams): Promise<AuthorizeResult> {
  if (!params.code) {
    throw new StripeConnectError('Missing required parameter: code', HTTP_BAD_REQUEST);
  }

  const stripe = createStripeClient();

  const tokenResponse = await stripe.oauth.token({
    grant_type: 'authorization_code',
    code: params.code,
  });

  if (!tokenResponse.stripe_user_id) {
    throw new StripeConnectError(
      'Failed to retrieve Stripe account ID from OAuth response',
      HTTP_INTERNAL_SERVER_ERROR,
    );
  }

  const connectedAccountId = tokenResponse.stripe_user_id;

  const organizationId = await resolveOrganizationId({
    state: params.state,
    connectedAccountId,
    stripe,
  });

  await verifyOrganizationExists(organizationId);
  await saveStripeAccountId({
    organizationId,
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

async function fetchUserOrganization(authUserId: string): Promise<{
  organizationId: string;
}> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('role, organization_id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    throw new StripeConnectError('Unauthorized - User not found in database', HTTP_UNAUTHORIZED);
  }

  if (!hasAnyRole(data.role, ['organizer', 'admin'])) {
    throw new StripeConnectError(
      'Unauthorized - Organizer or admin access required',
      HTTP_FORBIDDEN,
    );
  }

  if (!data.organization_id) {
    throw new StripeConnectError('No organization found for this user', HTTP_BAD_REQUEST);
  }

  return { organizationId: data.organization_id };
}

async function getOrCreateStripeAccount(params: {
  organizationId: string;
  userContext: OnboardUserContext;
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
    email: params.userContext.email ?? undefined,
    metadata: {
      organization_id: params.organizationId,
      user_id: params.userContext.authUserId,
    },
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
  baseUrl: string;
}): Promise<OnboardUrlResult> {
  const stripe = createStripeClient();

  const { organizationId } = await fetchUserOrganization(params.userContext.authUserId);

  const connectedAccountId = await getOrCreateStripeAccount({
    organizationId,
    userContext: params.userContext,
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
