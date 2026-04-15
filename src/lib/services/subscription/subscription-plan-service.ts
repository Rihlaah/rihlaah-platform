import { hasAnyRole, hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export class SubscriptionPlanError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly payload?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'SubscriptionPlanError';
  }
}

interface ConflictingOrganisation {
  organisatieId: string;
  bedrijfsnaam: string;
  actieveReizen: number;
}

interface SubscriptionPlanLimits {
  maxOrganisatoren: number;
  maxActieveReizen: number;
}

async function verifyAdminAccess(authUserId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data || !hasRole(data.role, 'admin')) {
    throw new SubscriptionPlanError('Forbidden', HTTP_FORBIDDEN);
  }
}

async function fetchCurrentPlanLimit(planId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('actieve_reizen')
    .eq('id', planId)
    .single();

  if (error || !data) {
    throw new SubscriptionPlanError('Plan not found', HTTP_NOT_FOUND);
  }

  return Number(data.actieve_reizen);
}

interface ActiveSubscription {
  organisatie_id: string;
  organisatie: { id: string; bedrijfsnaam: string } | Array<{ id: string; bedrijfsnaam: string }>;
}

async function fetchActiveSubscriptions(planId: string): Promise<ActiveSubscription[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(`organisatie_id, organisatie:organisaties(id, bedrijfsnaam)`)
    .eq('plan_id', planId)
    .eq('status', 'actief');

  if (error) {
    throw new SubscriptionPlanError('Internal server error', HTTP_INTERNAL_SERVER_ERROR);
  }

  return (data ?? []) as unknown as ActiveSubscription[];
}

async function countActiveTrips(organisatieId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { count, error } = await supabase
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .eq('organisatie_id', organisatieId)
    .in('status', ['op_reis', 'gepland']);

  if (error) {
    return 0;
  }

  return count ?? 0;
}

function extractBedrijfsnaam(organisatie: ActiveSubscription['organisatie']): string {
  if (Array.isArray(organisatie)) {
    return organisatie[0]?.bedrijfsnaam ?? 'Onbekend';
  }
  return organisatie?.bedrijfsnaam ?? 'Onbekend';
}

async function findConflictingOrganisations(params: {
  planId: string;
  newLimit: number;
}): Promise<ConflictingOrganisation[]> {
  const subscriptions = await fetchActiveSubscriptions(params.planId);
  const conflicts: ConflictingOrganisation[] = [];

  for (const subscription of subscriptions) {
    const activeCount = await countActiveTrips(subscription.organisatie_id);
    const bedrijfsnaam = extractBedrijfsnaam(subscription.organisatie);

    if (activeCount > params.newLimit) {
      conflicts.push({
        organisatieId: subscription.organisatie_id,
        bedrijfsnaam,
        actieveReizen: activeCount,
      });
    }
  }

  return conflicts;
}

async function validateTripLimitReduction(params: {
  planId: string;
  currentLimit: number;
  newLimit: number;
}): Promise<void> {
  const { currentLimit, newLimit, planId } = params;
  const isReduction = currentLimit !== -1 && newLimit !== -1 && newLimit < currentLimit;

  if (!isReduction) {
    return;
  }

  const conflicts = await findConflictingOrganisations({
    planId,
    newLimit,
  });

  if (conflicts.length > 0) {
    throw new SubscriptionPlanError('TRIP_LIMIT_REDUCTION_BLOCKED', HTTP_FORBIDDEN, {
      conflictingOrganisations: conflicts,
    });
  }
}

export async function updateSubscriptionPlan(params: {
  planId: string;
  authUserId: string;
  updateData: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  await verifyAdminAccess(params.authUserId);

  const currentLimit = await fetchCurrentPlanLimit(params.planId);

  if (params.updateData.actieve_reizen !== undefined && params.updateData.actieve_reizen !== null) {
    await validateTripLimitReduction({
      planId: params.planId,
      currentLimit,
      newLimit: Number(params.updateData.actieve_reizen),
    });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('subscription_plans')
    .update({
      ...params.updateData,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.planId)
    .select()
    .single();

  if (error) {
    throw new SubscriptionPlanError('Internal server error', HTTP_INTERNAL_SERVER_ERROR);
  }

  return data as Record<string, unknown>;
}

interface UserOrgContext {
  authUserId: string;
  requestedOrganisatieId: string | null;
}

async function resolveOrganisatieForLimits(context: UserOrgContext): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('role, organisatie_id')
    .eq('auth_user_id', context.authUserId)
    .single();

  if (error || !data) {
    throw new SubscriptionPlanError('Unauthorized - User not found in database', HTTP_UNAUTHORIZED);
  }

  if (!hasAnyRole(data.role, ['organisator', 'admin'])) {
    throw new SubscriptionPlanError(
      'Unauthorized - Organisator or admin access required',
      HTTP_FORBIDDEN,
    );
  }

  const organisatieId = context.requestedOrganisatieId ?? data.organisatie_id;

  if (!organisatieId) {
    throw new SubscriptionPlanError('organisatie_id is required', HTTP_BAD_REQUEST);
  }

  const isOrganisatorAccessingOtherOrg =
    hasRole(data.role, 'organisator') && data.organisatie_id !== organisatieId;

  if (isOrganisatorAccessingOtherOrg) {
    throw new SubscriptionPlanError(
      'Forbidden - Cannot access limits for other organisations',
      HTTP_FORBIDDEN,
    );
  }

  return organisatieId;
}

interface SubscriptionJoinResult {
  plan_id: string;
  status: string;
  subscription_plans:
    | { organisatoren: number; actieve_reizen: number }
    | Array<{ organisatoren: number; actieve_reizen: number }>;
}

function extractPlanFromJoin(
  subscription: SubscriptionJoinResult,
): { organisatoren: number; actieve_reizen: number } | null {
  if (Array.isArray(subscription.subscription_plans)) {
    return subscription.subscription_plans[0] ?? null;
  }
  if (subscription.subscription_plans && typeof subscription.subscription_plans === 'object') {
    return subscription.subscription_plans;
  }
  return null;
}

export async function getSubscriptionLimits(
  context: UserOrgContext,
): Promise<SubscriptionPlanLimits | null> {
  const organisatieId = await resolveOrganisatieForLimits(context);

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(`plan_id, status, subscription_plans!inner(organisatoren, actieve_reizen)`)
    .eq('organisatie_id', organisatieId)
    .eq('status', 'actief')
    .order('start_datum', { ascending: false })
    .limit(1);

  if (error) {
    throw new SubscriptionPlanError('Internal server error', HTTP_INTERNAL_SERVER_ERROR);
  }

  if (!data || data.length === 0) {
    return null;
  }

  const plan = extractPlanFromJoin(data[0] as unknown as SubscriptionJoinResult);

  if (!plan) {
    return null;
  }

  return {
    maxOrganisatoren: plan.organisatoren ?? 0,
    maxActieveReizen: plan.actieve_reizen ?? 0,
  };
}
