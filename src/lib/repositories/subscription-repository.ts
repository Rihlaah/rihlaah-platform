import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { supabase } from '@/lib/supabase/client';

import type { OrganizationSubscriptionWithDetails, SubscriptionPlan } from '@/lib/types';

// ─── Subscription plan helpers ────────────────────────────────────────────────

export type PlanLimits = { maxOrganizers: number; maxActieveReizen: number };

export type PlanLimitsRow = { organizers: number; active_trips: number };

export function extractPlanFromJoinResult(
  raw: PlanLimitsRow | PlanLimitsRow[] | null,
): PlanLimitsRow | null {
  if (!raw) {
    return null;
  }
  if (Array.isArray(raw)) {
    return raw.length > 0 ? raw[0] : null;
  }
  return raw;
}

export function buildPlanLimits(plan: PlanLimitsRow | null): PlanLimits {
  return {
    maxOrganizers: plan?.organizers ?? 0,
    maxActieveReizen: plan?.active_trips ?? 0,
  };
}

// ─── Organization subscription helpers ───────────────────────────────────────

function buildTodayString(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
}

async function deactivateExpiredSubscriptions(expiredIds: string[]): Promise<void> {
  if (expiredIds.length === 0) {
    return;
  }

  try {
    await supabase
      .from('organization_subscriptions')
      .update({ status: 'inactive', updated_at: new Date().toISOString() })
      .in('id', expiredIds);
  } catch {
    // intentionally ignored
  }
}

function classifySubscriptionsByExpiry(
  subscriptions: { id: string; end_date: string | null }[],
  todayString: string,
): { validIds: string[]; expiredIds: string[] } {
  const validIds: string[] = [];
  const expiredIds: string[] = [];

  for (const sub of subscriptions) {
    if (!sub.end_date) {
      continue;
    }
    if (sub.end_date >= todayString) {
      validIds.push(sub.id);
    } else {
      expiredIds.push(sub.id);
    }
  }

  return { validIds, expiredIds };
}

async function fetchActiveSubscriptionRecords(
  organizationId: string,
): Promise<{ id: string; end_date: string | null }[]> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select('id, status, end_date, start_date')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('start_date', { ascending: false });

  if (error) {
    return [];
  }

  return data ?? [];
}

// ─── Subscription Plan Repository ────────────────────────────────────────────

export const subscriptionPlanService = {
  async getById(id: string): Promise<SubscriptionPlan> {
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as SubscriptionPlan;
  },

  async getLimitsForOrganization(organizationId: string): Promise<PlanLimits | null> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        plan_id,
        status,
        subscription_plans!inner(
          organizers,
          active_trips
        )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .order('start_date', { ascending: false })
      .limit(1);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return null;
    }

    const subscription = data[0];
    const plan = extractPlanFromJoinResult(
      subscription.subscription_plans as PlanLimitsRow | PlanLimitsRow[] | null,
    );

    return buildPlanLimits(plan);
  },

  async getLimitsForOrganizationAdmin(organizationId: string): Promise<PlanLimits | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('organization_subscriptions')
      .select(
        `
        plan_id,
        status,
        subscription_plans!inner(
          organizers,
          active_trips
        )
      `,
      )
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .order('start_date', { ascending: false })
      .limit(1);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return null;
    }

    const subscription = data[0];
    const plan = extractPlanFromJoinResult(
      subscription.subscription_plans as PlanLimitsRow | PlanLimitsRow[] | null,
    );

    return buildPlanLimits(plan);
  },
};

// ─── Organization Subscription Repository ────────────────────────────────────

export const organizationSubscriptionService = {
  async hasActiveSubscription(organizationId: string): Promise<boolean> {
    const todayString = buildTodayString();
    const subscriptions = await fetchActiveSubscriptionRecords(organizationId);

    if (subscriptions.length === 0) {
      return false;
    }

    const { validIds, expiredIds } = classifySubscriptionsByExpiry(subscriptions, todayString);

    await deactivateExpiredSubscriptions(expiredIds);

    return validIds.length > 0;
  },

  async getByOrganizationId(
    organizationId: string,
  ): Promise<OrganizationSubscriptionWithDetails | null> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        organization:organizations(id, company_name),
        plan:subscription_plans(id, name, price)
      `,
      )
      .eq('organization_id', organizationId)
      .order('start_date', { ascending: false })
      .limit(1);

    if (error) {
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }

    return Array.isArray(data) && data.length > 0
      ? (data[0] as OrganizationSubscriptionWithDetails)
      : null;
  },
};
