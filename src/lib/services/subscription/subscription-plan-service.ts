import { createCookieUserClientFor, resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export class SubscriptionPlanError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'SubscriptionPlanError';
  }
}

interface SubscriptionPlanLimits {
  maxOrganizers: number;
  maxActieveReizen: number;
}

interface UserOrgContext {
  authUserId: string;
  requestedOrganizationId: string | null;
}

async function resolveOrganizationForLimits(context: UserOrgContext): Promise<string> {
  const userClient = await createCookieUserClientFor(context.authUserId);
  const caller = await resolveOrganizerCaller(
    userClient,
    context.authUserId,
    context.requestedOrganizationId,
  );

  if (!caller) {
    throw new SubscriptionPlanError(await serverMessage('access.userNotFound'), HTTP_UNAUTHORIZED);
  }

  if (!canActAsOrganizer(caller.roles)) {
    throw new SubscriptionPlanError(
      await serverMessage('access.organizerRequired'),
      HTTP_FORBIDDEN,
    );
  }

  const organizationId = context.requestedOrganizationId ?? caller.organizationId;

  if (!organizationId) {
    throw new SubscriptionPlanError(
      await serverMessage('access.organizationIdRequired'),
      HTTP_BAD_REQUEST,
    );
  }

  if (caller.organizationId !== organizationId) {
    throw new SubscriptionPlanError(await serverMessage('access.limitsOtherOrg'), HTTP_FORBIDDEN);
  }

  return organizationId;
}

interface SubscriptionJoinResult {
  plan_id: string;
  status: string;
  subscription_plans:
    | { organizers: number; active_trips: number }
    | Array<{ organizers: number; active_trips: number }>;
}

function extractPlanFromJoin(
  subscription: SubscriptionJoinResult,
): { organizers: number; active_trips: number } | null {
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
    .select(`plan_id, status, subscription_plans!inner(organizers, active_trips)`)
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
    maxActieveReizen: plan.active_trips ?? 0,
  };
}
