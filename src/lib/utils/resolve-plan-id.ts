import { isUuid } from '@/lib/utils/uuid';

// The plan to show for an organization: the active subscription's plan id.
// organizations.subscription_plan is a legacy label (e.g. "basic"), not an id,
// so it is only used when it is a real uuid; otherwise no plan lookup happens.
export function resolvePlanId(
  subscriptionPlanId: string | null | undefined,
  legacyOrganizationPlan: string | null | undefined,
): string | null {
  if (isUuid(subscriptionPlanId)) {
    return subscriptionPlanId;
  }
  return isUuid(legacyOrganizationPlan) ? legacyOrganizationPlan : null;
}
