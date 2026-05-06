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

interface ConflictingOrganization {
  organizationId: string;
  company_name: string;
  actieveReizen: number;
}

interface SubscriptionPlanLimits {
  maxOrganizers: number;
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
  organization_id: string;
  organization: { id: string; company_name: string } | Array<{ id: string; company_name: string }>;
}

async function fetchActiveSubscriptions(planId: string): Promise<ActiveSubscription[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(`organization_id, organization:organizations(id, company_name)`)
    .eq('plan_id', planId)
    .eq('status', 'active');

  if (error) {
    throw new SubscriptionPlanError('Internal server error', HTTP_INTERNAL_SERVER_ERROR);
  }

  return (data ?? []) as unknown as ActiveSubscription[];
}

async function countActiveTrips(organizationId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { count, error } = await supabase
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .in('status', ['on_trip', 'planned']);

  if (error) {
    return 0;
  }

  return count ?? 0;
}

function extractCompanyName(organization: ActiveSubscription['organization']): string {
  if (Array.isArray(organization)) {
    return organization[0]?.company_name ?? 'Onbekend';
  }
  return organization?.company_name ?? 'Onbekend';
}

async function findConflictingOrganizations(params: {
  planId: string;
  newLimit: number;
}): Promise<ConflictingOrganization[]> {
  const subscriptions = await fetchActiveSubscriptions(params.planId);
  const conflicts: ConflictingOrganization[] = [];

  for (const subscription of subscriptions) {
    const activeCount = await countActiveTrips(subscription.organization_id);
    const company_name = extractCompanyName(subscription.organization);

    if (activeCount > params.newLimit) {
      conflicts.push({
        organizationId: subscription.organization_id,
        company_name,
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

  const conflicts = await findConflictingOrganizations({
    planId,
    newLimit,
  });

  if (conflicts.length > 0) {
    throw new SubscriptionPlanError('TRIP_LIMIT_REDUCTION_BLOCKED', HTTP_FORBIDDEN, {
      conflictingOrganizations: conflicts,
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
  requestedOrganizationId: string | null;
}

async function resolveOrganizationForLimits(context: UserOrgContext): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('role, organization_id')
    .eq('auth_user_id', context.authUserId)
    .single();

  if (error || !data) {
    throw new SubscriptionPlanError('Unauthorized - User not found in database', HTTP_UNAUTHORIZED);
  }

  if (!hasAnyRole(data.role, ['organizer', 'admin'])) {
    throw new SubscriptionPlanError(
      'Unauthorized - Organizer or admin access required',
      HTTP_FORBIDDEN,
    );
  }

  const organizationId = context.requestedOrganizationId ?? data.organization_id;

  if (!organizationId) {
    throw new SubscriptionPlanError('organization_id is required', HTTP_BAD_REQUEST);
  }

  const isOrganizerAccessingOtherOrg =
    hasRole(data.role, 'organizer') && data.organization_id !== organizationId;

  if (isOrganizerAccessingOtherOrg) {
    throw new SubscriptionPlanError(
      'Forbidden - Cannot access limits for other organizations',
      HTTP_FORBIDDEN,
    );
  }

  return organizationId;
}

interface SubscriptionJoinResult {
  plan_id: string;
  status: string;
  subscription_plans:
    | { organizers: number; actieve_reizen: number }
    | Array<{ organizers: number; actieve_reizen: number }>;
}

function extractPlanFromJoin(
  subscription: SubscriptionJoinResult,
): { organizers: number; actieve_reizen: number } | null {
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
  const organizationId = await resolveOrganizationForLimits(context);

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(`plan_id, status, subscription_plans!inner(organizers, actieve_reizen)`)
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('start_date', { ascending: false })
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
    maxOrganizers: plan.organizers ?? 0,
    maxActieveReizen: plan.actieve_reizen ?? 0,
  };
}
