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

type PlanLimits = { maxOrganisatoren: number; maxActieveReizen: number };

type PlanLimitsRow = { organisatoren: number; actieve_reizen: number };

type ConflictingOrganisation = {
  organisatieId: string;
  bedrijfsnaam: string;
  actieveReizen: number;
};

type SubscriptionForConflict = {
  organisatie_id: string;
  organisatie: { bedrijfsnaam: string } | { bedrijfsnaam: string }[] | null;
};

function extractPlanFromJoinResult(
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

function buildPlanLimits(plan: PlanLimitsRow | null): PlanLimits {
  return {
    maxOrganisatoren: plan?.organisatoren ?? 0,
    maxActieveReizen: plan?.actieve_reizen ?? 0,
  };
}

async function fetchActiveSubscriptionsForPlan(planId: string): Promise<SubscriptionForConflict[]> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select(
      `
      organisatie_id,
      organisatie:organisaties(id, bedrijfsnaam)
    `,
    )
    .eq('plan_id', planId)
    .eq('status', 'actief');

  if (error) {
    console.error('Error fetching active subscriptions:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as SubscriptionForConflict[];
}

function extractBedrijfsnaam(
  organisatie: SubscriptionForConflict['organisatie'],
  fallback: string,
): string {
  if (!organisatie) {
    return fallback;
  }
  if (Array.isArray(organisatie)) {
    return organisatie[0]?.bedrijfsnaam ?? fallback;
  }
  return organisatie.bedrijfsnaam ?? fallback;
}

async function buildConflictingOrganisationEntry(
  subscription: SubscriptionForConflict,
  newValue: number,
): Promise<ConflictingOrganisation | null> {
  const { tripService } = await import('@/lib/database');
  const activeTripsCount = await tripService.getActiveTripsCount(subscription.organisatie_id);

  if (activeTripsCount <= newValue) {
    return null;
  }

  return {
    organisatieId: subscription.organisatie_id,
    bedrijfsnaam: extractBedrijfsnaam(subscription.organisatie, 'Onbekend'),
    actieveReizen: activeTripsCount,
  };
}

async function findConflictingOrganisations(
  planId: string,
  newValue: number,
): Promise<ConflictingOrganisation[]> {
  const activeSubscriptions = await fetchActiveSubscriptionsForPlan(planId);

  if (activeSubscriptions.length === 0) {
    return [];
  }

  const results: ConflictingOrganisation[] = [];

  for (const subscription of activeSubscriptions) {
    try {
      const conflict = await buildConflictingOrganisationEntry(subscription, newValue);
      if (conflict) {
        results.push(conflict);
      }
    } catch (error) {
      console.error(
        `Error checking active trips for organisatie ${subscription.organisatie_id}:`,
        error,
      );
    }
  }

  return results;
}

function throwTripLimitReductionBlocked(
  conflictingOrganisations: ConflictingOrganisation[],
): never {
  const error = new Error('TRIP_LIMIT_REDUCTION_BLOCKED');
  (
    error as Error & { conflictingOrganisations: ConflictingOrganisation[] }
  ).conflictingOrganisations = conflictingOrganisations;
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

  const conflicting = await findConflictingOrganisations(planId, newValue);

  if (conflicting.length > 0) {
    throwTripLimitReductionBlocked(conflicting);
  }
}

async function validateActieveReizenUpdate(
  planId: string,
  newActieveReizen: number,
): Promise<void> {
  const currentPlan = await subscriptionPlanService.getById(planId);
  const currentValue = Number(currentPlan.actieve_reizen);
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
      .update({ status: 'inactief', updated_at: new Date().toISOString() })
      .in('id', expiredIds);

    if (error) {
      console.error('Error deactivating expired subscriptions:', error);
    }
  } catch (error) {
    console.error('Error deactivating expired subscriptions:', error);
  }
}

function classifySubscriptionsByExpiry(
  subscriptions: { id: string; eind_datum: string | null }[],
  todayString: string,
): { validIds: string[]; expiredIds: string[] } {
  const validIds: string[] = [];
  const expiredIds: string[] = [];

  for (const sub of subscriptions) {
    if (!sub.eind_datum) {
      continue;
    }
    if (sub.eind_datum >= todayString) {
      validIds.push(sub.id);
    } else {
      expiredIds.push(sub.id);
    }
  }

  return { validIds, expiredIds };
}

async function fetchActiveSubscriptionRecords(
  organisatieId: string,
): Promise<{ id: string; eind_datum: string | null }[]> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select('id, status, eind_datum, start_datum')
    .eq('organisatie_id', organisatieId)
    .eq('status', 'actief')
    .order('start_datum', { ascending: false });

  if (error) {
    console.error('Error fetching subscriptions:', error);
    return [];
  }

  return data ?? [];
}

async function deactivateOrganisatieIfActive(organisatieId: string): Promise<void> {
  try {
    const { data: orgData } = await supabase
      .from('organisaties')
      .select('status')
      .eq('id', organisatieId)
      .single();

    if ((orgData as OrgStatus | null)?.status === 'actief') {
      const { organisatieService } = await import('@/lib/database');
      await organisatieService.update(organisatieId, { status: 'inactief' });
    }
  } catch (deactivateError) {
    console.error('Error deactivating organisation:', deactivateError);
  }
}

async function enforceOrganisatorLimitsOnPlanChange(
  organisatieId: string,
): Promise<{ enforcementResult: unknown } | Record<string, never>> {
  try {
    const { organisatorService } = await import('@/lib/database');
    const enforcementResult = await organisatorService.enforceOrganisatorLimits(organisatieId);
    return { enforcementResult };
  } catch (enforcementError) {
    console.error('Error enforcing organisator limits:', enforcementError);
    console.warn('Warning: Subscription updated but organisator limit enforcement failed');
    return {};
  }
}

async function fetchCurrentSubscriptionMeta(id: string): Promise<{
  organisatie_id: string;
  plan_id: string;
  eind_datum: string;
  status: string;
} | null> {
  const { data, error } = await supabase
    .from('organization_subscriptions')
    .select('organisatie_id, plan_id, eind_datum, status')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching current subscription:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return data as {
    organisatie_id: string;
    plan_id: string;
    eind_datum: string;
    status: string;
  } | null;
}

function buildUpdatePayloadWithAutoStatus(
  formData: Partial<OrganizationSubscriptionFormData>,
  currentMeta: {
    eind_datum: string;
    status: string;
  },
  todayString: string,
): Partial<OrganizationSubscriptionFormData> {
  const finalEndDate = formData.eind_datum ?? currentMeta.eind_datum;
  const finalStatus = formData.status ?? currentMeta.status;
  const updateData = { ...formData };

  const isExpired = finalEndDate && finalEndDate < todayString;
  const wouldBeActive = finalStatus === 'actief';

  if (isExpired && wouldBeActive) {
    updateData.status = 'inactief';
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
      .order('prijs', { ascending: true });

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

  async getLimitsForOrganisatie(organisatieId: string): Promise<PlanLimits | null> {
    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin
      .from('organization_subscriptions')
      .select(
        `
        plan_id,
        status,
        subscription_plans!inner(
          organisatoren,
          actieve_reizen
        )
      `,
      )
      .eq('organisatie_id', organisatieId)
      .eq('status', 'actief')
      .order('start_datum', { ascending: false })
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
        naam: formData.naam,
        prijs: formData.prijs,
        organisatoren: formData.organisatoren,
        actieve_reizen: formData.actieve_reizen,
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
    if (formData.actieve_reizen !== undefined && formData.actieve_reizen !== null) {
      await validateActieveReizenUpdate(id, formData.actieve_reizen);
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
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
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
      .from('organisaties')
      .select('id, bedrijfsnaam, status')
      .order('bedrijfsnaam', { ascending: true });

    if (orgError) {
      console.error('Supabase error fetching organizations:', orgError);
      throw new Error(`Database error: ${orgError.message}`);
    }

    const { data: subscriptions, error: subError } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        plan:subscription_plans(id, naam, prijs, price_per_pax)
      `,
      )
      .order('start_datum', { ascending: false });

    if (subError) {
      console.error('Supabase error fetching subscriptions:', subError);
      throw new Error(`Database error: ${subError.message}`);
    }

    return organizations.map((org) => {
      const subscription = subscriptions.find((sub) => sub.organisatie_id === org.id);
      return {
        organisatie: org,
        subscription: subscription
          ? ({ ...subscription, organisatie: org } as OrganizationSubscriptionWithDetails)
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
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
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

  async hasActiveSubscription(organisatieId: string): Promise<boolean> {
    const todayString = buildTodayString();
    const subscriptions = await fetchActiveSubscriptionRecords(organisatieId);

    if (subscriptions.length === 0) {
      return false;
    }

    const { validIds, expiredIds } = classifySubscriptionsByExpiry(subscriptions, todayString);

    await deactivateExpiredSubscriptions(expiredIds);

    return validIds.length > 0;
  },

  async getByOrganisatieId(
    organisatieId: string,
  ): Promise<OrganizationSubscriptionWithDetails | null> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
      `,
      )
      .eq('organisatie_id', organisatieId)
      .order('start_datum', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Supabase error getting subscription by organisation ID:', {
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
    organisatieId: string,
  ): Promise<OrganizationSubscription> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .insert({
        organisatie_id: organisatieId,
        plan_id: formData.plan_id,
        start_datum: formData.start_datum,
        eind_datum: formData.eind_datum,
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

    const hasActiveSubscription = await this.hasActiveSubscription(organisatieId);

    if (!hasActiveSubscription) {
      await deactivateOrganisatieIfActive(organisatieId);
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

    const hasActive = await this.hasActiveSubscription(currentMeta.organisatie_id);

    if (!hasActive) {
      await deactivateOrganisatieIfActive(currentMeta.organisatie_id);
    }

    const planChanged =
      formData.plan_id && currentMeta.plan_id && formData.plan_id !== currentMeta.plan_id;

    if (planChanged) {
      const extra = await enforceOrganisatorLimitsOnPlanChange(currentMeta.organisatie_id);
      if ('enforcementResult' in extra) {
        return { ...data, enforcementResult: extra.enforcementResult };
      }
    }

    return data;
  },

  async getSubscriptionsByOrganisatieId(
    organisatieId: string,
  ): Promise<OrganizationSubscriptionWithDetails[]> {
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(
        `
        *,
        plan:subscription_plans(id, naam, prijs)
      `,
      )
      .eq('organisatie_id', organisatieId)
      .order('start_datum', { ascending: false });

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
