import Stripe from 'stripe';

import { hasAnyRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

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
    throw new StripeConnectError('Stripe configuration error - STRIPE_SECRET_KEY missing', 500);
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2025-11-17.clover',
  });
}

interface AuthorizeParams {
  code: string;
  state: string | null;
}

interface AuthorizeResult {
  stripeAccountId: string;
}

async function resolveOrganisationId(params: {
  state: string | null;
  connectedAccountId: string;
  stripe: Stripe;
}): Promise<string> {
  if (params.state) {
    return params.state;
  }

  const account = await params.stripe.accounts.retrieve(params.connectedAccountId);
  const organisationId = account.metadata?.organisation_id;

  if (!organisationId) {
    throw new StripeConnectError(
      'Could not determine organisation_id. Please provide state parameter.',
      400,
    );
  }

  return organisationId;
}

async function verifyOrganisationExists(organisationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('organisaties')
    .select('id')
    .eq('id', organisationId)
    .single();

  if (error) {
    throw new StripeConnectError('Organisation not found', 404);
  }
}

async function saveStripeAccountId(params: {
  organisationId: string;
  stripeAccountId: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('organisaties')
    .update({ stripe_account_id: params.stripeAccountId })
    .eq('id', params.organisationId);

  if (error) {
    throw new StripeConnectError('Failed to save Stripe account ID', 500);
  }
}

export async function authorizeStripeConnect(params: AuthorizeParams): Promise<AuthorizeResult> {
  if (!params.code) {
    throw new StripeConnectError('Missing required parameter: code', 400);
  }

  const stripe = createStripeClient();

  const tokenResponse = await stripe.oauth.token({
    grant_type: 'authorization_code',
    code: params.code,
  });

  if (!tokenResponse.stripe_user_id) {
    throw new StripeConnectError('Failed to retrieve Stripe account ID from OAuth response', 500);
  }

  const connectedAccountId = tokenResponse.stripe_user_id;

  const organisationId = await resolveOrganisationId({
    state: params.state,
    connectedAccountId,
    stripe,
  });

  await verifyOrganisationExists(organisationId);
  await saveStripeAccountId({
    organisationId,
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

async function fetchUserOrganisation(authUserId: string): Promise<{
  organisatieId: string;
}> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('role, organisatie_id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    throw new StripeConnectError('Unauthorized - User not found in database', 401);
  }

  if (!hasAnyRole(data.role, ['organisator', 'admin'])) {
    throw new StripeConnectError('Unauthorized - Organisator or admin access required', 403);
  }

  if (!data.organisatie_id) {
    throw new StripeConnectError('No organisation found for this user', 400);
  }

  return { organisatieId: data.organisatie_id };
}

async function getOrCreateStripeAccount(params: {
  organisatieId: string;
  userContext: OnboardUserContext;
  stripe: Stripe;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data: organisation, error } = await supabase
    .from('organisaties')
    .select('stripe_account_id')
    .eq('id', params.organisatieId)
    .single();

  if (error) {
    throw new StripeConnectError('Failed to fetch organisation', 500);
  }

  if (organisation?.stripe_account_id) {
    return organisation.stripe_account_id;
  }

  const account = await params.stripe.accounts.create({
    type: 'standard',
    country: 'NL',
    email: params.userContext.email ?? undefined,
    metadata: {
      organisation_id: params.organisatieId,
      user_id: params.userContext.authUserId,
    },
  });

  await saveStripeAccountId({
    organisationId: params.organisatieId,
    stripeAccountId: account.id,
  });

  return account.id;
}

function buildOnboardingUrls(params: { baseUrl: string; organisatieId: string }): {
  returnUrl: string;
  refreshUrl: string;
} {
  const base = `${params.baseUrl}/dashboard/organisator/mijn-organisatie`;
  return {
    returnUrl: `${base}?stripe_connect=success&state=${params.organisatieId}`,
    refreshUrl: `${base}?stripe_connect=refresh&state=${params.organisatieId}`,
  };
}

export async function generateOnboardUrl(params: {
  userContext: OnboardUserContext;
  baseUrl: string;
}): Promise<OnboardUrlResult> {
  const stripe = createStripeClient();

  const { organisatieId } = await fetchUserOrganisation(params.userContext.authUserId);

  const connectedAccountId = await getOrCreateStripeAccount({
    organisatieId,
    userContext: params.userContext,
    stripe,
  });

  const { returnUrl, refreshUrl } = buildOnboardingUrls({
    baseUrl: params.baseUrl,
    organisatieId,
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
