import { supabase } from '@/lib/supabase/client';

import { organizerService } from './organizer-repository';
import {
  organizationSubscriptionService,
  subscriptionPlanService,
} from './subscription-repository';

import type {
  Organization,
  OrganizationFormData,
  OrganizationSubscription,
  Organizer,
  OrganizerFormData,
} from '@/lib/types';

// ============================================================
// Organization Repository
// Extracted from lib/database.ts — organizationService and
// organizationWithOrganizersService
// ============================================================

type OrgStatus = 'active' | 'inactive' | 'pending';

async function deactivateActiveOrganizers(organizationId: string): Promise<void> {
  const { data: activeOrganizers, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (fetchError) {
    console.error('Error fetching active organizers:', fetchError);
    return;
  }

  if (!activeOrganizers || activeOrganizers.length === 0) {
    return;
  }

  const organizerIds = activeOrganizers.map((org) => org.id);
  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .in('id', organizerIds);

  if (updateError) {
    console.error('Error deactivating organizers:', updateError);
  }
}

async function activateInactiveOrganizersWithinLimit(
  organizationId: string,
  maxAllowed: number | typeof Infinity,
  currentActiveCount: number,
): Promise<void> {
  const availableSlots =
    maxAllowed === Infinity ? Infinity : Math.max(0, (maxAllowed as number) - currentActiveCount);

  if (availableSlots === 0) {
    return;
  }

  const { data: inactiveOrganizers, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'inactive')
    .order('created_at', { ascending: true });

  if (fetchError) {
    console.error('Error fetching inactive organizers:', fetchError);
    return;
  }

  if (!inactiveOrganizers || inactiveOrganizers.length === 0) {
    return;
  }

  const toActivate =
    availableSlots === Infinity
      ? inactiveOrganizers
      : inactiveOrganizers.slice(0, availableSlots as number);

  const organizerIds = toActivate.map((org) => org.id);
  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .in('id', organizerIds);

  if (updateError) {
    console.error('Error activating organizers:', updateError);
  }
}

async function handleActivateToActive(
  organizationId: string,
  currentStatus: OrgStatus,
): Promise<void> {
  const hasActiveSubscription =
    await organizationSubscriptionService.hasActiveSubscription(organizationId);

  if (!hasActiveSubscription) {
    throw new Error('NO_ACTIVE_SUBSCRIPTION');
  }

  if (currentStatus !== 'inactive') {
    return;
  }

  const limits = await subscriptionPlanService.getLimitsForOrganization(organizationId);
  if (!limits) {
    return;
  }

  const currentActiveCount = await organizerService.getActiveCountByOrganizationId(organizationId);
  const maxAllowed = limits.maxOrganizers === -1 ? Infinity : limits.maxOrganizers;

  await activateInactiveOrganizersWithinLimit(organizationId, maxAllowed, currentActiveCount);
}

async function handleStatusTransition(
  organizationId: string,
  currentStatus: OrgStatus,
  newStatus: string | undefined,
): Promise<void> {
  if (newStatus === 'inactive' && currentStatus !== 'inactive') {
    await deactivateActiveOrganizers(organizationId);
    return;
  }

  if (newStatus === 'active') {
    await handleActivateToActive(organizationId, currentStatus);
  }
}

async function fetchCurrentOrganizationStatus(id: string): Promise<OrgStatus> {
  const { data: currentOrg, error: fetchError } = await supabase
    .from('organizations')
    .select('status')
    .eq('id', id)
    .single();

  if (fetchError) {
    console.error('Error fetching current organization:', fetchError);
    throw new Error(`Database error: ${fetchError.message}`);
  }

  return currentOrg?.status as OrgStatus;
}

function buildOrganizationUpdatePayload(
  formData: Partial<OrganizationFormData>,
): Record<string, unknown> {
  return {
    company_name: formData.company_name,
    address: formData.address,
    email: formData.email,
    postal_code: formData.postal_code,
    phone: formData.phone,
    city: formData.city,
    mobile: formData.mobile,
    status: formData.status,
    contact_first_name: formData.contactFirstName,
    contact_last_name: formData.contactLastName,
    contact_mobile: formData.contactMobile,
    contact_email: formData.contactEmail,
    iban: formData.iban,
    vat_number: formData.btwNummer,
    billing_email: formData.facturatieEmail,
    coc_number: formData.kvkNummer,
    subscription_plan: formData.subscription_plan,
    updated_at: new Date().toISOString(),
  };
}

async function createOrganizationSubscription(
  organizationId: string,
  planId: string,
): Promise<OrganizationSubscription | null> {
  try {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 1);

    return await organizationSubscriptionService.create(
      {
        plan_id: planId,
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0],
        status: 'active',
      },
      organizationId,
    );
  } catch (error) {
    console.error('Error creating subscription:', error);
    return null;
  }
}

async function createOrganizerWithAuthUser(
  organizationId: string,
  organizerData: OrganizerFormData,
  createdBy?: string,
): Promise<{ organizer: Organizer; user: Organizer }> {
  const response = await fetch('/api/auth/create-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: organizerData.email, password: 'TempPassword123!' }),
  });

  const result = (await response.json()) as { userId?: string; error?: string };

  if (!response.ok) {
    console.error('Error creating auth user:', result.error);
    throw new Error(result.error || 'Failed to create auth user');
  }

  if (!result.userId) {
    throw new Error('No user ID returned from auth user creation');
  }

  return organizerService.createWithUser(organizationId, organizerData, result.userId, createdBy);
}

export const organizationService = {
  async getAll(): Promise<Organization[]> {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organization[];
  },

  async getActiveCount(): Promise<number> {
    const { count, error } = await supabase
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active');

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return count || 0;
  },

  async getActivityData(
    periods: number = 7,
    periodType: 'day' | 'week' | 'month' | 'year' = 'week',
  ) {
    const { data, error } = await supabase
      .from('organizations')
      .select('created_at, status')
      .eq('status', 'active')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Supabase error getting activity data:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return buildActivityPeriodData(data, periods, periodType);
  },

  async getById(id: string): Promise<Organization> {
    const { data, error } = await supabase.from('organizations').select('*').eq('id', id).single();

    if (error) {
      throw error;
    }

    return data as Organization;
  },

  async create(formData: OrganizationFormData): Promise<Organization> {
    const organizationData = {
      company_name: formData.company_name,
      address: formData.address,
      email: formData.email,
      postal_code: formData.postal_code,
      phone: formData.phone,
      city: formData.city,
      mobile: formData.mobile,
      status: formData.status as OrgStatus,
      contact_first_name: formData.contactFirstName,
      contact_last_name: formData.contactLastName,
      contact_mobile: formData.contactMobile,
      contact_email: formData.contactEmail,
      iban: formData.iban,
      vat_number: formData.btwNummer,
      billing_email: formData.facturatieEmail,
      coc_number: formData.kvkNummer,
      subscription_plan: formData.subscription_plan || null,
    };

    const { data, error } = await supabase
      .from('organizations')
      .insert(organizationData)
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating organization:', {
        message: error.message,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }

    return data as Organization;
  },

  async update(id: string, formData: Partial<OrganizationFormData>): Promise<Organization> {
    const currentStatus = await fetchCurrentOrganizationStatus(id);
    await handleStatusTransition(id, currentStatus, formData.status);

    const updateData = buildOrganizationUpdatePayload(formData);

    const { data, error } = await supabase
      .from('organizations')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organization;
  },

  async ensureOrganizersInactive(id: string): Promise<{ deactivated: number; message: string }> {
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('status')
      .eq('id', id)
      .single();

    if (orgError || !org) {
      console.error('Error fetching organization:', orgError);
      return { deactivated: 0, message: 'Organisatie niet gevonden' };
    }

    if (org.status !== 'inactive') {
      return { deactivated: 0, message: 'Organization is niet inactief' };
    }

    return deactivateAndCountOrganizers(id);
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('organizations').delete().eq('id', id);

    if (error) {
      console.error('Supabase error deleting organization:', {
        message: error.message,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }
  },
};

async function deactivateAndCountOrganizers(
  id: string,
): Promise<{ deactivated: number; message: string }> {
  const { data: allOrganizers, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', id)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (fetchError) {
    console.error('Error fetching organizers:', fetchError);
    return { deactivated: 0, message: 'Fout bij ophalen organizers' };
  }

  if (!allOrganizers || allOrganizers.length === 0) {
    return { deactivated: 0, message: 'Geen actieve organisatoren' };
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .eq('organization_id', id)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (updateError) {
    console.error('Error deactivating organizers:', updateError);
    return { deactivated: 0, message: `Fout bij deactiveren: ${updateError.message}` };
  }

  return {
    deactivated: allOrganizers.length,
    message: `${allOrganizers.length} organisator(en) gedeactiveerd`,
  };
}

function getWeekNumber(date: Date): number {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  utcDate.setUTCDate(
    utcDate.getUTCDate() + ISO_WEEK_OFFSET - (utcDate.getUTCDay() || DAYS_IN_WEEK),
  );
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil(((utcDate.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / DAYS_IN_WEEK);
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mrt',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dec',
];
const END_OF_DAY_HOURS = 23;
const END_OF_DAY_MINUTES = 59;
const END_OF_DAY_SECONDS = 59;
const END_OF_DAY_MS = 999;
const DAYS_IN_WEEK = 7;
const DAYS_OFFSET_FOR_WEEK_END = 6;
const ISO_WEEK_OFFSET = 4;
const MS_PER_DAY = 86400000;
const DECEMBER_MONTH_INDEX = 11;
const DECEMBER_LAST_DAY = 31;

function buildPeriodBounds(
  now: Date,
  index: number,
  periodType: 'day' | 'week' | 'month' | 'year',
): { periodStart: Date; periodEnd: Date; label: string } {
  if (periodType === 'day') {
    const periodStart = new Date(now);
    periodStart.setDate(now.getDate() - index);
    periodStart.setHours(0, 0, 0, 0);
    const periodEnd = new Date(periodStart);
    periodEnd.setHours(END_OF_DAY_HOURS, END_OF_DAY_MINUTES, END_OF_DAY_SECONDS, END_OF_DAY_MS);
    return {
      periodStart,
      periodEnd,
      label: `${periodStart.getDate()} ${MONTH_NAMES[periodStart.getMonth()]}`,
    };
  }

  if (periodType === 'week') {
    const targetDate = new Date(now);
    targetDate.setDate(now.getDate() - index * DAYS_IN_WEEK);
    const dayOfWeek = targetDate.getDay() || DAYS_IN_WEEK;
    const periodStart = new Date(targetDate);
    periodStart.setDate(targetDate.getDate() - dayOfWeek + 1);
    periodStart.setHours(0, 0, 0, 0);
    const periodEnd = new Date(periodStart);
    periodEnd.setDate(periodStart.getDate() + DAYS_OFFSET_FOR_WEEK_END);
    periodEnd.setHours(END_OF_DAY_HOURS, END_OF_DAY_MINUTES, END_OF_DAY_SECONDS, END_OF_DAY_MS);
    return { periodStart, periodEnd, label: `Week ${getWeekNumber(periodStart)}` };
  }

  if (periodType === 'month') {
    const periodStart = new Date(now.getFullYear(), now.getMonth() - index, 1);
    periodStart.setHours(0, 0, 0, 0);
    const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0);
    periodEnd.setHours(END_OF_DAY_HOURS, END_OF_DAY_MINUTES, END_OF_DAY_SECONDS, END_OF_DAY_MS);
    return {
      periodStart,
      periodEnd,
      label: `${MONTH_NAMES[periodStart.getMonth()]} ${periodStart.getFullYear()}`,
    };
  }

  const periodStart = new Date(now.getFullYear() - index, 0, 1);
  periodStart.setHours(0, 0, 0, 0);
  const periodEnd = new Date(periodStart.getFullYear(), DECEMBER_MONTH_INDEX, DECEMBER_LAST_DAY);
  periodEnd.setHours(END_OF_DAY_HOURS, END_OF_DAY_MINUTES, END_OF_DAY_SECONDS, END_OF_DAY_MS);
  return { periodStart, periodEnd, label: `${periodStart.getFullYear()}` };
}

function buildActivityPeriodData(
  data: Array<{ created_at: string }>,
  periods: number,
  periodType: 'day' | 'week' | 'month' | 'year',
) {
  const now = new Date();
  const periodData = [];

  for (let i = periods - 1; i >= 0; i--) {
    const { periodStart, periodEnd, label } = buildPeriodBounds(now, i, periodType);

    const countUpToThisPeriod = data.filter((org) => {
      return new Date(org.created_at) <= periodEnd;
    }).length;

    periodData.push({
      week: label,
      count: countUpToThisPeriod,
      weekStart: periodStart.toISOString().split('T')[0],
      weekEnd: periodEnd.toISOString().split('T')[0],
    });
  }

  return periodData;
}

interface CreateOrganizationWithOrganizersResult {
  organization: Organization;
  organizers: Organizer[];
}

interface CreateWithUsersResult extends CreateOrganizationWithOrganizersResult {
  users: Organizer[];
  subscription: OrganizationSubscription | null;
}

export const organizationWithOrganizersService = {
  async createOrganizationWithOrganizers(
    organizationData: OrganizationFormData,
    organizersData: OrganizerFormData[],
  ): Promise<CreateOrganizationWithOrganizersResult> {
    const organization = await organizationService.create(organizationData);
    let organizers: Organizer[] = [];

    if (organizersData.length > 0) {
      organizers = await organizerService.createMultiple(organization.id, organizersData);
    }

    return { organization, organizers };
  },

  async createOrganizationWithOrganizersAndUsers(
    organizationData: OrganizationFormData,
    organizersData: OrganizerFormData[],
    createdBy?: string,
  ): Promise<CreateWithUsersResult> {
    const organization = await organizationService.create(organizationData);

    const subscription = organizationData.subscription_plan
      ? await createOrganizationSubscription(organization.id, organizationData.subscription_plan)
      : null;

    const results = await createAllOrganizersWithUsers(organization.id, organizersData, createdBy);

    return {
      organization,
      organizers: results.map((result) => result.organizer),
      users: results.map((result) => result.user),
      subscription,
    };
  },
};

async function createAllOrganizersWithUsers(
  organizationId: string,
  organizersData: OrganizerFormData[],
  createdBy?: string,
): Promise<Array<{ organizer: Organizer; user: Organizer }>> {
  const results: Array<{ organizer: Organizer; user: Organizer }> = [];

  for (const organizerData of organizersData) {
    try {
      const result = await createOrganizerWithAuthUser(organizationId, organizerData, createdBy);
      results.push(result);
    } catch (error) {
      console.error('Error creating organizer with user:', error);
      for (const organizerResult of results) {
        await organizerService.delete(organizerResult.organizer.id);
      }
      throw error;
    }
  }

  return results;
}
