import { subscriptionPlanService } from '@/lib/repositories/subscription-repository';
import { createAuthUser } from '@/lib/services/auth/auth-user-service';
import { OrganizationBusinessRuleError } from '@/lib/services/organization/organization-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  Organization,
  OrganizationFormData,
  OrganizationSubscription,
  Organizer,
  OrganizerFormData,
} from '@/lib/types';

// ============================================================
// Organization Create Service (server-only)
//
// Server-side replacement for the client flow that used to live in
// organizationWithOrganizersService.createOrganizationWithOrganizersAndUsers.
// Runs privileged writes on the service-role admin client and enforces a
// real organizer-limit check (the client path silently swallowed it).
// ============================================================

const TEMP_PASSWORD = 'TempPassword123!';
const UNLIMITED_ORGANIZERS = -1;
const SUBSCRIPTION_TERM_YEARS = 1;

export interface CreateOrganizationWithOrganizersParams {
  organization: OrganizationFormData;
  organizers: OrganizerFormData[];
  createdBy: string | null;
}

export interface CreateOrganizationWithOrganizersResult {
  organization: Organization;
  organizers: Organizer[];
  users: Organizer[];
  subscription: OrganizationSubscription | null;
}

interface OrganizerUserParams {
  organizationId: string;
  formData: OrganizerFormData;
  authUserId: string;
  createdBy: string | null;
}

async function insertOrganization(formData: OrganizationFormData): Promise<Organization> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .insert({
      company_name: formData.company_name,
      address: formData.address,
      email: formData.email,
      postal_code: formData.postal_code,
      phone: formData.phone,
      city: formData.city,
      mobile: formData.mobile,
      // The form defaults status to '', which violates organizations_status_check;
      // omit it so the column default ('pending') applies.
      status: formData.status || undefined,
      contact_first_name: formData.contactFirstName,
      contact_last_name: formData.contactLastName,
      contact_mobile: formData.contactMobile,
      contact_email: formData.contactEmail,
      iban: formData.iban,
      vat_number: formData.vatNumber,
      billing_email: formData.billingEmail,
      coc_number: formData.cocNumber,
      subscription_plan: formData.subscription_plan || null,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Database error: ${error.message} (Code: ${error.code})`);
  }

  return data as Organization;
}

async function insertOrganizationSubscription(
  organizationId: string,
  planId: string,
): Promise<OrganizationSubscription | null> {
  try {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + SUBSCRIPTION_TERM_YEARS);

    const { data, error } = await getSupabaseAdmin()
      .from('organization_subscriptions')
      .insert({
        organization_id: organizationId,
        plan_id: planId,
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0],
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      return null;
    }

    return data as OrganizationSubscription;
  } catch {
    return null;
  }
}

async function countActiveOrganizers(organizationId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return count ?? 0;
}

async function assertCanAddOrganizer(organizationId: string): Promise<void> {
  const currentCount = await countActiveOrganizers(organizationId);
  const limits = await subscriptionPlanService.getLimitsForOrganizationAdmin(organizationId);

  if (!limits) {
    throw new OrganizationBusinessRuleError(
      'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    );
  }

  if (limits.maxOrganizers === UNLIMITED_ORGANIZERS) {
    return;
  }

  if (currentCount >= limits.maxOrganizers) {
    throw new OrganizationBusinessRuleError(
      `Uw huidige abonnement staat maximaal ${limits.maxOrganizers} organisator(en) toe. U heeft momenteel ${currentCount} actieve organisator(en). Neem contact op met uw accountmanager om uw abonnement te upgraden.`,
    );
  }
}

async function findExistingOrganizationUser(
  organizationId: string,
  authUserId: string,
): Promise<{ id: string; role: string | string[] } | null> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  return data as { id: string; role: string | string[] } | null;
}

async function updateUserWithOrganizerRole(
  existingUser: { id: string; role: string | string[] },
  formData: OrganizerFormData,
): Promise<Organizer> {
  const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role];
  const updatedRoles = currentRoles.includes('organizer')
    ? currentRoles
    : [...currentRoles, 'organizer'];

  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .update({
      role: updatedRoles,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      // '' means "not selected" — leave the existing status untouched rather than
      // writing a value users_status_check rejects.
      status: formData.status || undefined,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existingUser.id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update user account: ${error.message}`);
  }

  return data as Organizer;
}

function mapInsertUserError(error: { code?: string; message: string }): Error {
  const isDuplicate =
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('duplicate key') ||
    error.message.includes('unique constraint');

  if (isDuplicate) {
    return new OrganizationBusinessRuleError(
      'Er bestaat al een organisator met dit e-mailadres. Update het profiel van de huidige organisator, of gebruik een nieuw e-mailadres.',
    );
  }

  return new Error(`Failed to create user account: ${error.message}`);
}

async function insertOrganizerUser(params: OrganizerUserParams): Promise<Organizer> {
  const { organizationId, formData, authUserId, createdBy } = params;

  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: formData.email,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      role: ['organizer'],
      organization_id: organizationId,
      // '' violates users_status_check, and the users.status column default is still the
      // pre-rename 'actief' (also invalid), so an explicit fallback is required here.
      status: formData.status || 'active',
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    throw mapInsertUserError(error);
  }

  return data as Organizer;
}

async function upsertOrganizerUser(params: OrganizerUserParams): Promise<Organizer> {
  const existingUser = await findExistingOrganizationUser(params.organizationId, params.authUserId);

  return existingUser
    ? updateUserWithOrganizerRole(existingUser, params.formData)
    : insertOrganizerUser(params);
}

async function createOrganizerWithUser(
  organizationId: string,
  formData: OrganizerFormData,
  createdBy: string | null,
): Promise<Organizer> {
  await assertCanAddOrganizer(organizationId);

  const authResult = await createAuthUser({ email: formData.email, password: TEMP_PASSWORD });
  if (!authResult.success || !authResult.userId) {
    throw new Error(authResult.error || 'Failed to create auth user');
  }

  return upsertOrganizerUser({
    organizationId,
    formData,
    authUserId: authResult.userId,
    createdBy,
  });
}

async function rollbackOrganizerUser(userId: string): Promise<void> {
  const { data: user, error: fetchError } = await getSupabaseAdmin()
    .from('users')
    .select('id, email, auth_user_id, role, organization_id')
    .eq('id', userId)
    .contains('role', ['organizer'])
    .single();

  if (fetchError) {
    throw new Error(`Database error: ${fetchError.message}`);
  }

  const currentRoles = Array.isArray(user.role) ? user.role : [user.role];

  if (currentRoles.length > 1) {
    await removeOrganizerRole(userId, currentRoles);
  } else {
    await deleteOrganizerUserRecord(userId);
  }
}

async function removeOrganizerRole(userId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organizer');

  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
}

async function deleteOrganizerUserRecord(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').delete().eq('id', userId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
}

async function createAllOrganizers(
  organizationId: string,
  organizers: OrganizerFormData[],
  createdBy: string | null,
): Promise<Organizer[]> {
  const created: Organizer[] = [];

  for (const organizer of organizers) {
    try {
      created.push(await createOrganizerWithUser(organizationId, organizer, createdBy));
    } catch (error) {
      for (const user of created) {
        await rollbackOrganizerUser(user.id);
      }
      throw error;
    }
  }

  return created;
}

export async function createOrganizationWithOrganizersAndUsers(
  params: CreateOrganizationWithOrganizersParams,
): Promise<CreateOrganizationWithOrganizersResult> {
  // Pre-flight: rejecting here keeps the organization row from being created
  // and orphaned when the organizer limit check would fail anyway.
  if (params.organizers.length > 0 && !params.organization.subscription_plan) {
    throw new OrganizationBusinessRuleError(
      'Selecteer een abonnement om organisatoren te kunnen toevoegen.',
    );
  }

  const organization = await insertOrganization(params.organization);

  const subscription = params.organization.subscription_plan
    ? await insertOrganizationSubscription(organization.id, params.organization.subscription_plan)
    : null;

  const users = await createAllOrganizers(organization.id, params.organizers, params.createdBy);

  return { organization, organizers: users, users, subscription };
}
