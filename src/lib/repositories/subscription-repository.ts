import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { supabase } from '@/lib/supabase/client';

import type {
  OrganizationSubscription,
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  OrganizationWithSubscription,
  SubscriptionPlan,
  SubscriptionPlanFormData,
} from '@/lib/types';

// ─── Subscription plan helpers ────────────────────────────────────────────────

export type PlanLimits = { maxOrganizers: number; maxActieveReizen: number };

export type PlanLimitsRow = { organizers: number; active_trips: number };

type ConflictingOrganization = {
  organizationId: string;
  company_name: string;
  actieveReizen: number;
};

type SubscriptionForConflict = {
  organization_id: string;
  organization: { company_name: string } | { company_name: string }[] | null;
};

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

async function fetchActiveSubscriptionsForPlan(planId: string): Promise<SubscriptionForConflict[]> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(
      `
      organization_id,
      organization:organizations(id, company_name)
    `,
    )
    .eq('plan_id', planId)
    .eq('status', 'active');

  if (error) {
    console.error('Error fetching active subscriptions:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as SubscriptionForConflict[];
}

function extractCompanyName(
  organization: SubscriptionForConflict['organization'],
  fallback: string,
): string {
  if (!organization) {
    return fallback;
  }
  if (Array.isArray(organization)) {
    return organization[0]?.company_name ?? fallback;
  }
  return organization.company_name ?? fallback;
}

async function buildConflictingOrganizationEntry(
  subscription: SubscriptionForConflict,
  newValue: number,
): Promise<ConflictingOrganization | null> {
  const { tripService } = await import('@/lib/database');
  const activeTripsCount = await tripService.getActiveTripsCount(subscription.organization_id);

  if (activeTripsCount <= newValue) {
    return null;
  }

  return {
    organizationId: subscription.organization_id,
    company_name: extractCompanyName(subscription.organization, 'Onbekend'),
    actieveReizen: activeTripsCount,
  };
}

async function findConflictingOrganizations(
  planId: string,
  newValue: number,
): Promise<ConflictingOrganization[]> {
  const activeSubscriptions = await fetchActiveSubscriptionsForPlan(planId);

  if (activeSubscriptions.length === 0) {
    return [];
  }

  const results: ConflictingOrganization[] = [];

  for (const subscription of activeSubscriptions) {
    try {
      const conflict = await buildConflictingOrganizationEntry(subscription, newValue);
      if (conflict) {
        results.push(conflict);
      }
    } catch (error) {
      console.error(
        `Error checking active trips for organization ${subscription.organization_id}:`,
        error,
      );
    }
  }

  return results;
}

function throwTripLimitReductionBlocked(
  conflictingOrganizations: ConflictingOrganization[],
): never {
  const error = new Error('TRIP_LIMIT_REDUCTION_BLOCKED');
  (
    error as Error & { conflictingOrganizations: ConflictingOrganization[] }
  ).conflictingOrganizations = conflictingOrganizations;
  throw error;
}

async function enforceActieveReizenReduction(
  planId: string,
  currentValue: number,
  newValue: number,
): Promise<void> {
  const isUnlimited = currentValue === -1 || newValue === -1;
  const isNotReducing = newValue >= currentValue;

  if (isUnlimited || isNotReducing) {
    return;
  }

  const conflicting = await findConflictingOrganizations(planId, newValue);

  if (conflicting.length > 0) {
    throwTripLimitReductionBlocked(conflicting);
  }
}

async function validateActieveReizenUpdate(
  planId: string,
  newActieveReizen: number,
): Promise<void> {
  const currentPlan = await subscriptionPlanService.getById(planId);
  const currentValue = Number(currentPlan.active_trips);
  const newValue = Number(newActieveReizen);

  await enforceActieveReizenReduction(planId, currentValue, newValue);
}

async function persistSubscriptionPlanUpdate(
  id: string,
  formData: Partial<SubscriptionPlanFormData>,
): Promise<SubscriptionPlan> {
  const { data, error } = await supabase
    .from('subscription_plans')
    .update({
      ...formData,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Supabase error:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return data as SubscriptionPlan;
}

// ─── Organization subscription helpers ───────────────────────────────────────

type OrgStatus = { status: string };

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
    const { error } = await supabase
      .from('organization_subscriptions')
      .update({ status: 'inactive', updated_at: new Date().toISOString() })
      .in('id', expiredIds);

    if (error) {
      console.error('Error deactivating expired subscriptions:', error);
    }
  } catch (error) {
    console.error('Error deactivating expired subscriptions:', error);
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
    console.error('Error fetching subscriptions:', error);
    return [];
  }

  return data ?? [];
}

async function deactivateOrganizationIfActive(organizationId: string): Promise<void> {
  try {
    const { data: orgData } = await supabase
      .from('organizations')
      .select('status')
      .eq('id', organizationId)
      .single();

    if ((orgData as OrgStatus | null)?.status === 'active') {
      const { organizationService } = await import('@/lib/database');
      await organizationService.update(organizationId, { status: 'inactive' });
    }
  } catch (deactivateError) {
    console.error('Error deactivating organization:', deactivateError);
  }
}

async function enforceOrganizerLimitsOnPlanChange(
  organizationId: string,
): Promise<{ enforcementResult: unknown } | Record<string, never>> {
  try {
    const { organizerService } = await import('@/lib/database');
    const enforcementResult = await organizerService.enforceOrganizerLimits(organizationId);
    return { enforcementResult };
  } catch (enforcementError) {
    console.error('Error enforcing organizer limits:', enforcementError);
    console.warn('Warning: Subscription updated but organizer limit enforcement failed');
    return {};
  }
}

async function fetchCurrentSubscriptionMeta(id: string): Promise<{
  organization_id: string;
  plan_id: string;
  end_date: string;
  status: string;
} | null> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select('organization_id, plan_id, end_date, status')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching current subscription:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return data as {
    organization_id: string;
    plan_id: string;
    end_date: string;
    status: string;
  } | null;
}

function buildUpdatePayloadWithAutoStatus(
  formData: Partial<OrganizationSubscriptionFormData>,
  currentMeta: {
    end_date: string;
    status: string;
  },
  todayString: string,
): Partial<OrganizationSubscriptionFormData> {
  const finalEndDate = formData.end_date ?? currentMeta.end_date;
  const finalStatus = formData.status ?? currentMeta.status;
  const updateData = { ...formData };

  const isExpired = finalEndDate && finalEndDate < todayString;
  const wouldBeActive = finalStatus === 'active';

  if (isExpired && wouldBeActive) {
    updateData.status = 'inactive';
  }

  return updateData;
}

async function persistOrganizationSubscriptionUpdate(
  id: string,
  updateData: Partial<OrganizationSubscriptionFormData>,
): Promise<OrganizationSubscription> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .update({
      ...updateData,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Supabase error:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return data as OrganizationSubscription;
}

// ─── Subscription Plan Repository ────────────────────────────────────────────

export const subscriptionPlanService = {
  async getAll(): Promise<SubscriptionPlan[]> {
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .order('price', { ascending: true });

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as SubscriptionPlan[];
  },

  async getById(id: string): Promise<SubscriptionPlan> {
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Supabase error:', error);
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
      console.error('Supabase error:', error);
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
      console.error('Supabase error:', error);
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

  async create(formData: SubscriptionPlanFormData): Promise<SubscriptionPlan> {
    const { data, error } = await supabase
      .from('subscription_plans')
      .insert({
        name: formData.name,
        price: formData.price,
        organizers: formData.organizers,
        active_trips: formData.active_trips,
        email_support: formData.email_support,
        support_24_7: formData.support_24_7,
      })
      .select()
      .single();

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as SubscriptionPlan;
  },

  async update(id: string, formData: Partial<SubscriptionPlanFormData>): Promise<SubscriptionPlan> {
    if (formData.active_trips !== undefined && formData.active_trips !== null) {
      await validateActieveReizenUpdate(id, formData.active_trips);
    }

    return persistSubscriptionPlanUpdate(id, formData);
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('subscription_plans').delete().eq('id', id);

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },
};

// ─── Organization Subscription Repository ────────────────────────────────────

export const organizationSubscriptionService = {
  async getAll(): Promise<OrganizationSubscriptionWithDetails[]> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        organization:organizations(id, company_name),
        plan:subscription_plans(id, name, price)
      `,
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as OrganizationSubscriptionWithDetails[];
  },

  async getAllOrganizationsWithSubscriptions(): Promise<OrganizationWithSubscription[]> {
    const { data: organizations, error: orgError } = await supabase
      .from('organizations')
      .select('id, company_name, status')
      .order('company_name', { ascending: true });

    if (orgError) {
      console.error('Supabase error fetching organizations:', orgError);
      throw new Error(`Database error: ${orgError.message}`);
    }

    const { data: subscriptions, error: subError } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        plan:subscription_plans(id, name, price, price_per_pax)
      `,
      )
      .order('start_date', { ascending: false });

    if (subError) {
      console.error('Supabase error fetching subscriptions:', subError);
      throw new Error(`Database error: ${subError.message}`);
    }

    return organizations.map((org) => {
      const subscription = subscriptions.find((sub) => sub.organization_id === org.id);
      return {
        organization: org,
        subscription: subscription
          ? ({ ...subscription, organization: org } as OrganizationSubscriptionWithDetails)
          : null,
      };
    });
  },

  async getById(id: string): Promise<OrganizationSubscriptionWithDetails> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        organization:organizations(id, company_name),
        plan:subscription_plans(id, name, price)
      `,
      )
      .eq('id', id)
      .single();

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as OrganizationSubscriptionWithDetails;
  },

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
      console.error('Supabase error getting subscription by organization ID:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }

    return Array.isArray(data) && data.length > 0
      ? (data[0] as OrganizationSubscriptionWithDetails)
      : null;
  },

  async create(
    formData: OrganizationSubscriptionFormData,
    organizationId: string,
  ): Promise<OrganizationSubscription> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .insert({
        organization_id: organizationId,
        plan_id: formData.plan_id,
        start_date: formData.start_date,
        end_date: formData.end_date,
        status: formData.status,
      })
      .select()
      .single();

    if (error) {
      console.error('Supabase error details:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }

    const hasActiveSubscription = await this.hasActiveSubscription(organizationId);

    if (!hasActiveSubscription) {
      await deactivateOrganizationIfActive(organizationId);
    }

    return data as OrganizationSubscription;
  },

  async update(
    id: string,
    formData: Partial<OrganizationSubscriptionFormData>,
  ): Promise<OrganizationSubscription & { enforcementResult?: unknown }> {
    const currentMeta = await fetchCurrentSubscriptionMeta(id);

    if (!currentMeta) {
      throw new Error(`Subscription ${id} not found`);
    }

    const todayString = buildTodayString();
    const updateData = buildUpdatePayloadWithAutoStatus(formData, currentMeta, todayString);

    const data = await persistOrganizationSubscriptionUpdate(id, updateData);

    const hasActive = await this.hasActiveSubscription(currentMeta.organization_id);

    if (!hasActive) {
      await deactivateOrganizationIfActive(currentMeta.organization_id);
    }

    const planChanged =
      formData.plan_id && currentMeta.plan_id && formData.plan_id !== currentMeta.plan_id;

    if (planChanged) {
      const extra = await enforceOrganizerLimitsOnPlanChange(currentMeta.organization_id);
      if ('enforcementResult' in extra) {
        return { ...data, enforcementResult: extra.enforcementResult };
      }
    }

    return data;
  },

  async getSubscriptionsByOrganizationId(
    organizationId: string,
  ): Promise<OrganizationSubscriptionWithDetails[]> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        plan:subscription_plans(id, name, price)
      `,
      )
      .eq('organization_id', organizationId)
      .order('start_date', { ascending: false });

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as OrganizationSubscriptionWithDetails[];
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('organization_subscriptions').delete().eq('id', id);

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },
};
