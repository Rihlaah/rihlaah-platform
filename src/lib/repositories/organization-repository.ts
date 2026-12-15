import { isEnabledLocale } from '@/lib/i18n/locale-registry';
import { supabase } from '@/lib/supabase/client';

import { organizerService } from './organizer-repository';
import {
  organizationSubscriptionService,
  subscriptionPlanService,
} from './subscription-repository';

import type { Organization, OrganizationFormData } from '@/lib/types';

// ============================================================
// Organization Repository
// Extracted from lib/database.ts — organizationService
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
    return;
  }

  if (!activeOrganizers || activeOrganizers.length === 0) {
    return;
  }

  const organizerIds = activeOrganizers.map((org) => org.id);
  await supabase
    .from('users')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .in('id', organizerIds);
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
  await supabase
    .from('users')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .in('id', organizerIds);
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
    vat_number: formData.vatNumber,
    billing_email: formData.billingEmail,
    coc_number: formData.cocNumber,
    subscription_plan: formData.subscription_plan,
    default_locale: formData.defaultLocale,
    updated_at: new Date().toISOString(),
  };
}

export const organizationService = {
  async getById(id: string): Promise<Organization> {
    const { data, error } = await supabase.from('organizations').select('*').eq('id', id).single();

    if (error) {
      throw error;
    }

    return data as Organization;
  },

  async update(id: string, formData: Partial<OrganizationFormData>): Promise<Organization> {
    // Card #703: only an enabled language can be an organisation's default.
    if (formData.defaultLocale !== undefined && !isEnabledLocale(formData.defaultLocale)) {
      throw new Error('INVALID_DEFAULT_LOCALE');
    }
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
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organization;
  },
};
