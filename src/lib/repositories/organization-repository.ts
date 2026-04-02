import { supabase } from '@/lib/supabase/client';

import { organisatorService } from './organizer-repository';
import {
  organizationSubscriptionService,
  subscriptionPlanService,
} from './subscription-repository';

import type {
  Organisatie,
  OrganisatieFormData,
  Organisator,
  OrganisatorFormData,
  OrganizationSubscription,
} from '@/lib/types';

// ============================================================
// Organization Repository
// Extracted from lib/database.ts — organisatieService and
// organisatieWithOrganisatorsService
// ============================================================

type OrgStatus = 'actief' | 'inactief' | 'pending';

async function deactivateActiveOrganisators(organisatieId: string): Promise<void> {
  const { data: activeOrganisators, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organisatie_id', organisatieId)
    .contains('role', ['organisator'])
    .eq('status', 'actief');

  if (fetchError) {
    console.error('Error fetching active organisators:', fetchError);
    return;
  }

  if (!activeOrganisators || activeOrganisators.length === 0) {
    return;
  }

  const organisatorIds = activeOrganisators.map((org) => org.id);
  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'inactief', updated_at: new Date().toISOString() })
    .in('id', organisatorIds);

  if (updateError) {
    console.error('Error deactivating organisators:', updateError);
  }
}

async function activateInactiveOrganisatorsWithinLimit(
  organisatieId: string,
  maxAllowed: number | typeof Infinity,
  currentActiveCount: number,
): Promise<void> {
  const availableSlots =
    maxAllowed === Infinity ? Infinity : Math.max(0, (maxAllowed as number) - currentActiveCount);

  if (availableSlots === 0) {
    return;
  }

  const { data: inactiveOrganisators, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organisatie_id', organisatieId)
    .contains('role', ['organisator'])
    .eq('status', 'inactief')
    .order('created_at', { ascending: true });

  if (fetchError) {
    console.error('Error fetching inactive organisators:', fetchError);
    return;
  }

  if (!inactiveOrganisators || inactiveOrganisators.length === 0) {
    return;
  }

  const toActivate =
    availableSlots === Infinity
      ? inactiveOrganisators
      : inactiveOrganisators.slice(0, availableSlots as number);

  const organisatorIds = toActivate.map((org) => org.id);
  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'actief', updated_at: new Date().toISOString() })
    .in('id', organisatorIds);

  if (updateError) {
    console.error('Error activating organisators:', updateError);
  }
}

async function handleActivateToActive(
  organisatieId: string,
  currentStatus: OrgStatus,
): Promise<void> {
  const hasActiveSubscription =
    await organizationSubscriptionService.hasActiveSubscription(organisatieId);

  if (!hasActiveSubscription) {
    throw new Error('NO_ACTIVE_SUBSCRIPTION');
  }

  if (currentStatus !== 'inactief') {
    return;
  }

  const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId);
  if (!limits) {
    return;
  }

  const currentActiveCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);
  const maxAllowed = limits.maxOrganisatoren === -1 ? Infinity : limits.maxOrganisatoren;

  await activateInactiveOrganisatorsWithinLimit(organisatieId, maxAllowed, currentActiveCount);
}

async function handleStatusTransition(
  organisatieId: string,
  currentStatus: OrgStatus,
  newStatus: string | undefined,
): Promise<void> {
  if (newStatus === 'inactief' && currentStatus !== 'inactief') {
    await deactivateActiveOrganisators(organisatieId);
    return;
  }

  if (newStatus === 'actief') {
    await handleActivateToActive(organisatieId, currentStatus);
  }
}

async function fetchCurrentOrganisatieStatus(id: string): Promise<OrgStatus> {
  const { data: currentOrg, error: fetchError } = await supabase
    .from('organisaties')
    .select('status')
    .eq('id', id)
    .single();

  if (fetchError) {
    console.error('Error fetching current organisation:', fetchError);
    throw new Error(`Database error: ${fetchError.message}`);
  }

  return currentOrg?.status as OrgStatus;
}

function buildOrganisatieUpdatePayload(
  formData: Partial<OrganisatieFormData>,
): Record<string, unknown> {
  return {
    bedrijfsnaam: formData.bedrijfsnaam,
    adres: formData.adres,
    email: formData.email,
    postcode: formData.postcode,
    telefoon: formData.telefoon,
    plaats: formData.plaats,
    mobiel: formData.mobiel,
    status: formData.status,
    contact_voornaam: formData.contactVoornaam,
    contact_achternaam: formData.contactAchternaam,
    contact_mobiel: formData.contactMobiel,
    contact_email: formData.contactEmail,
    iban: formData.iban,
    btw_nummer: formData.btwNummer,
    facturatie_email: formData.facturatieEmail,
    kvk_nummer: formData.kvkNummer,
    abonnementsplan: formData.abonnementsplan,
    updated_at: new Date().toISOString(),
  };
}

async function createOrganisatieSubscription(
  organisatieId: string,
  planId: string,
): Promise<OrganizationSubscription | null> {
  try {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 1);

    return await organizationSubscriptionService.create(
      {
        plan_id: planId,
        start_datum: startDate.toISOString().split('T')[0],
        eind_datum: endDate.toISOString().split('T')[0],
        status: 'actief',
      },
      organisatieId,
    );
  } catch (error) {
    console.error('Error creating subscription:', error);
    return null;
  }
}

async function createOrganisatorWithAuthUser(
  organisatieId: string,
  organisatorData: OrganisatorFormData,
  createdBy?: string,
): Promise<{ organisator: Organisator; user: Organisator }> {
  const response = await fetch('/api/auth/create-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: organisatorData.email, password: 'TempPassword123!' }),
  });

  const result = (await response.json()) as { userId?: string; error?: string };

  if (!response.ok) {
    console.error('Error creating auth user:', result.error);
    throw new Error(result.error || 'Failed to create auth user');
  }

  if (!result.userId) {
    throw new Error('No user ID returned from auth user creation');
  }

  return organisatorService.createWithUser({
    organisatieId,
    formData: organisatorData,
    authUserId: result.userId,
    createdBy,
  });
}

export const organisatieService = {
  async getAll(): Promise<Organisatie[]> {
    const { data, error } = await supabase
      .from('organisaties')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organisatie[];
  },

  async getActiveCount(): Promise<number> {
    const { count, error } = await supabase
      .from('organisaties')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'actief');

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
      .from('organisaties')
      .select('created_at, status')
      .eq('status', 'actief')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Supabase error getting activity data:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return buildActivityPeriodData(data, periods, periodType);
  },

  async getById(id: string): Promise<Organisatie> {
    const { data, error } = await supabase.from('organisaties').select('*').eq('id', id).single();

    if (error) {
      throw error;
    }

    return data as Organisatie;
  },

  async create(formData: OrganisatieFormData): Promise<Organisatie> {
    const organisatieData = {
      bedrijfsnaam: formData.bedrijfsnaam,
      adres: formData.adres,
      email: formData.email,
      postcode: formData.postcode,
      telefoon: formData.telefoon,
      plaats: formData.plaats,
      mobiel: formData.mobiel,
      status: formData.status as OrgStatus,
      contact_voornaam: formData.contactVoornaam,
      contact_achternaam: formData.contactAchternaam,
      contact_mobiel: formData.contactMobiel,
      contact_email: formData.contactEmail,
      iban: formData.iban,
      btw_nummer: formData.btwNummer,
      facturatie_email: formData.facturatieEmail,
      kvk_nummer: formData.kvkNummer,
      abonnementsplan: formData.abonnementsplan || null,
    };

    const { data, error } = await supabase
      .from('organisaties')
      .insert(organisatieData)
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating organisatie:', {
        message: error.message,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }

    return data as Organisatie;
  },

  async update(id: string, formData: Partial<OrganisatieFormData>): Promise<Organisatie> {
    const currentStatus = await fetchCurrentOrganisatieStatus(id);
    await handleStatusTransition(id, currentStatus, formData.status);

    const updateData = buildOrganisatieUpdatePayload(formData);

    const { data, error } = await supabase
      .from('organisaties')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organisatie;
  },

  async ensureOrganisatorsInactive(id: string): Promise<{ deactivated: number; message: string }> {
    const { data: org, error: orgError } = await supabase
      .from('organisaties')
      .select('status')
      .eq('id', id)
      .single();

    if (orgError || !org) {
      console.error('Error fetching organisation:', orgError);
      return { deactivated: 0, message: 'Organisatie niet gevonden' };
    }

    if (org.status !== 'inactief') {
      return { deactivated: 0, message: 'Organisatie is niet inactief' };
    }

    return deactivateAndCountOrganisators(id);
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('organisaties').delete().eq('id', id);

    if (error) {
      console.error('Supabase error deleting organisatie:', {
        message: error.message,
        code: error.code,
      });
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
    }
  },
};

async function deactivateAndCountOrganisators(
  id: string,
): Promise<{ deactivated: number; message: string }> {
  const { data: allOrganisators, error: fetchError } = await supabase
    .from('users')
    .select('id')
    .eq('organisatie_id', id)
    .contains('role', ['organisator'])
    .eq('status', 'actief');

  if (fetchError) {
    console.error('Error fetching organisators:', fetchError);
    return { deactivated: 0, message: 'Fout bij ophalen organisatoren' };
  }

  if (!allOrganisators || allOrganisators.length === 0) {
    return { deactivated: 0, message: 'Geen actieve organisatoren' };
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({ status: 'inactief', updated_at: new Date().toISOString() })
    .eq('organisatie_id', id)
    .contains('role', ['organisator'])
    .eq('status', 'actief');

  if (updateError) {
    console.error('Error deactivating organisators:', updateError);
    return { deactivated: 0, message: `Fout bij deactiveren: ${updateError.message}` };
  }

  return {
    deactivated: allOrganisators.length,
    message: `${allOrganisators.length} organisator(en) gedeactiveerd`,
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

interface CreateOrganisatieWithOrganisatorsResult {
  organisatie: Organisatie;
  organisators: Organisator[];
}

interface CreateWithUsersResult extends CreateOrganisatieWithOrganisatorsResult {
  users: Organisator[];
  subscription: OrganizationSubscription | null;
}

export const organisatieWithOrganisatorsService = {
  async createOrganisatieWithOrganisators(
    organisatieData: OrganisatieFormData,
    organisatorsData: OrganisatorFormData[],
  ): Promise<CreateOrganisatieWithOrganisatorsResult> {
    const organisatie = await organisatieService.create(organisatieData);
    let organisators: Organisator[] = [];

    if (organisatorsData.length > 0) {
      organisators = await organisatorService.createMultiple(organisatie.id, organisatorsData);
    }

    return { organisatie, organisators };
  },

  async createOrganisatieWithOrganisatorsAndUsers(
    organisatieData: OrganisatieFormData,
    organisatorsData: OrganisatorFormData[],
    createdBy?: string,
  ): Promise<CreateWithUsersResult> {
    const organisatie = await organisatieService.create(organisatieData);

    const subscription = organisatieData.abonnementsplan
      ? await createOrganisatieSubscription(organisatie.id, organisatieData.abonnementsplan)
      : null;

    const results = await createAllOrganisatorsWithUsers(
      organisatie.id,
      organisatorsData,
      createdBy,
    );

    return {
      organisatie,
      organisators: results.map((result) => result.organisator),
      users: results.map((result) => result.user),
      subscription,
    };
  },
};

async function createAllOrganisatorsWithUsers(
  organisatieId: string,
  organisatorsData: OrganisatorFormData[],
  createdBy?: string,
): Promise<Array<{ organisator: Organisator; user: Organisator }>> {
  const results: Array<{ organisator: Organisator; user: Organisator }> = [];

  for (const organisatorData of organisatorsData) {
    try {
      const result = await createOrganisatorWithAuthUser(organisatieId, organisatorData, createdBy);
      results.push(result);
    } catch (error) {
      console.error('Error creating organisator with user:', error);
      for (const organisatorResult of results) {
        await organisatorService.delete(organisatorResult.organisator.id);
      }
      throw error;
    }
  }

  return results;
}
