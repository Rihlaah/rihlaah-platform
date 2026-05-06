import { supabase } from '@/lib/supabase/client';

import { subscriptionPlanService } from './subscription-repository';

import type { Organizer, OrganizerFormData } from '@/lib/types';

// ============================================================
// Organizer Repository
// Extracted from lib/database.ts — organizerService
// ============================================================

async function fetchActiveOrganizerCount(organizationId: string): Promise<number> {
  const { count, error } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (error) {
    console.error('Supabase error getting organizers count from users table:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return count || 0;
}

async function checkOrganizerLimit(
  organizationId: string,
): Promise<{ canAdd: boolean; reason: string | null }> {
  const currentCount = await organizerService.getActiveCountByOrganizationId(organizationId);
  const limits = await subscriptionPlanService.getLimitsForOrganization(organizationId);

  if (!limits) {
    return {
      canAdd: false,
      reason: 'Geen actief subscription_plan gevonden. Neem contact op met uw accountmanager.',
    };
  }

  if (limits.maxOrganizers === -1) {
    return { canAdd: true, reason: null };
  }

  if (currentCount >= limits.maxOrganizers) {
    return {
      canAdd: false,
      reason: `Uw huidige abonnement staat maximaal ${limits.maxOrganizers} organisator(en) toe. U heeft momenteel ${currentCount} actieve organisator(en). Neem contact op met uw accountmanager om uw abonnement te upgraden.`,
    };
  }

  return { canAdd: true, reason: null };
}

interface CreateWithUserResult {
  organizer: Organizer;
  user: Organizer;
}

async function updateExistingUserWithOrganizerRole(
  existingUser: { id: string; role: string | string[] },
  formData: OrganizerFormData,
): Promise<Organizer> {
  const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role];
  const updatedRoles = currentRoles.includes('organizer')
    ? currentRoles
    : [...currentRoles, 'organizer'];

  const { data: updatedUser, error: updateError } = await supabase
    .from('users')
    .update({
      role: updatedRoles,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      status: formData.status as 'active' | 'inactive' | 'pending',
      updated_at: new Date().toISOString(),
    })
    .eq('id', existingUser.id)
    .select()
    .single();

  if (updateError) {
    console.error('Error updating user account:', updateError);
    throw new Error(`Failed to update user account: ${updateError.message}`);
  }

  return updatedUser as Organizer;
}

interface NewUserOptions {
  organizationId: string;
  formData: OrganizerFormData;
  authUserId: string;
  createdBy?: string;
}

export interface CreateWithUserParams {
  organizationId: string;
  formData: OrganizerFormData;
  authUserId: string;
  createdBy?: string;
}

async function createNewUserWithOrganizerRole(options: NewUserOptions): Promise<Organizer> {
  const { organizationId, formData, authUserId, createdBy } = options;
  const userData = {
    auth_user_id: authUserId,
    email: formData.email,
    first_name: formData.first_name,
    last_name: formData.last_name,
    mobile: formData.mobile,
    role: ['organizer'] as const,
    organization_id: organizationId,
    status: formData.status as 'active' | 'inactive' | 'pending',
    created_by: createdBy || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { data: newUser, error: userError } = await supabase
    .from('users')
    .insert(userData)
    .select()
    .single();

  if (userError) {
    console.error('Error creating user account:', userError);

    if (
      userError.code === '23505' ||
      userError.message.includes('unique_user_email_per_org') ||
      userError.message.includes('duplicate key') ||
      userError.message.includes('unique constraint')
    ) {
      throw new Error(
        'Er bestaat al een organisator met dit e-mailadres. Update het profiel van de huidige organisator, of gebruik een nieuw e-mailadres.',
      );
    }

    throw new Error(`Failed to create user account: ${userError.message}`);
  }

  return newUser as Organizer;
}

async function enforceExcessDeactivations(
  organizationId: string,
  excessCount: number,
): Promise<{ deactivated: number; message: string; deactivatedEmails: string[] }> {
  const { data: activeOrganizers, error: fetchError } = await supabase
    .from('users')
    .select('id, first_name, last_name, email, created_at')
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (fetchError) {
    console.error('Error fetching active organizers:', fetchError);
    throw new Error(`Database error: ${fetchError.message}`);
  }

  if (!activeOrganizers || activeOrganizers.length === 0) {
    return {
      deactivated: 0,
      message: 'Geen actieve organisatoren gevonden',
      deactivatedEmails: [],
    };
  }

  const organizersToDeactivate = activeOrganizers.slice(0, excessCount);
  let deactivatedCount = 0;
  const deactivatedEmails: string[] = [];

  for (const organizer of organizersToDeactivate) {
    const { error: userError } = await supabase
      .from('users')
      .update({ status: 'inactive', updated_at: new Date().toISOString() })
      .eq('id', organizer.id)
      .contains('role', ['organizer']);

    if (userError) {
      console.error(`Error deactivating user for ${organizer.email}:`, userError);
    } else {
      deactivatedCount++;
      deactivatedEmails.push(organizer.email);
    }
  }

  const message =
    deactivatedCount > 0
      ? `${deactivatedCount} organizer(en) automatisch op inactief gezet vanwege subscription_plan limiet: ${deactivatedEmails.join(', ')}`
      : 'Geen organisatoren gedeactiveerd';

  return { deactivated: deactivatedCount, message, deactivatedEmails };
}

async function removeOrganizerRole(userId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organizer');

  const { error: updateError } = await supabase
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (updateError) {
    console.error('Error updating user roles:', updateError);
    throw new Error(`Database error: ${updateError.message}`);
  }
}

async function deleteOrganizerUserRecord(userId: string): Promise<void> {
  const { error: deleteError } = await supabase.from('users').delete().eq('id', userId);

  if (deleteError) {
    console.error('Error deleting organizer from users table:', deleteError);
    throw new Error(`Database error: ${deleteError.message}`);
  }
}

export const organizerService = {
  async getByOrganizationId(organizationId: string): Promise<Organizer[]> {
    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('*')
      .eq('organization_id', organizationId)
      .contains('role', ['organizer'])
      .order('created_at', { ascending: false });

    if (usersError) {
      console.error('Error fetching organizers from users table:', usersError);
      throw usersError;
    }

    return (usersData || []) as Organizer[];
  },

  async getById(id: string): Promise<Organizer> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (error) {
      console.error('Supabase error getting organizer from users table:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organizer;
  },

  async getActiveCountByOrganizationId(organizationId: string): Promise<number> {
    return fetchActiveOrganizerCount(organizationId);
  },

  async canAddOrganizer(
    organizationId: string,
  ): Promise<{ canAdd: boolean; reason: string | null }> {
    try {
      return await checkOrganizerLimit(organizationId);
    } catch (error) {
      console.error('Error checking organizer limit:', error);
      return {
        canAdd: false,
        reason: 'Er is een fout opgetreden bij het controleren van de limiet. Probeer het opnieuw.',
      };
    }
  },

  async enforceOrganizerLimits(
    organizationId: string,
  ): Promise<{ deactivated: number; message: string; deactivatedEmails?: string[] }> {
    try {
      const currentCount = await this.getActiveCountByOrganizationId(organizationId);
      const limits = await subscriptionPlanService.getLimitsForOrganization(organizationId);

      if (!limits) {
        return { deactivated: 0, message: 'Geen actief subscription_plan gevonden' };
      }

      if (limits.maxOrganizers === -1) {
        return { deactivated: 0, message: 'Onbeperkt aantal organisatoren toegestaan' };
      }

      if (currentCount <= limits.maxOrganizers) {
        return { deactivated: 0, message: 'Binnen de limiet' };
      }

      const excessCount = currentCount - limits.maxOrganizers;
      return enforceExcessDeactivations(organizationId, excessCount);
    } catch (error) {
      console.error('Error enforcing organizer limits:', error);
      throw new Error(
        `Database error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { cause: error },
      );
    }
  },

  async create(organizationId: string, formData: OrganizerFormData): Promise<Organizer> {
    const organizerData = {
      organization_id: organizationId,
      first_name: formData.first_name,
      last_name: formData.last_name,
      email: formData.email,
      mobile: formData.mobile,
      status: formData.status as 'active' | 'inactive' | 'pending',
    };

    const { data, error } = await supabase
      .from('organizers')
      .insert(organizerData)
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating organizer:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organizer;
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async createWithUser(
    organizationId: string,
    formData: OrganizerFormData,
    authUserId: string,
    createdBy?: string | null,
    skipLimitCheck?: boolean,
  ): Promise<CreateWithUserResult> {
    if (!skipLimitCheck) {
      try {
        const limitCheck = await this.canAddOrganizer(organizationId);
        if (!limitCheck.canAdd) {
          throw new Error(limitCheck.reason || 'Organizer limiet bereikt');
        }
      } catch (error) {
        console.warn(
          'Limit check failed in createWithUser, assuming already checked in UI:',
          error,
        );
      }
    }

    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    const user = existingUser
      ? await updateExistingUserWithOrganizerRole(existingUser, formData)
      : await createNewUserWithOrganizerRole({
          organizationId,
          formData,
          authUserId,
          createdBy: createdBy ?? undefined,
        });

    return { organizer: user, user };
  },

  async createMultiple(
    organizationId: string,
    organizers: OrganizerFormData[],
  ): Promise<Organizer[]> {
    const organizerData = organizers.map((org) => ({
      organization_id: organizationId,
      first_name: org.first_name,
      last_name: org.last_name,
      email: org.email,
      mobile: org.mobile,
      status: org.status as 'active' | 'inactive' | 'pending',
    }));

    const { data, error } = await supabase.from('organizers').insert(organizerData).select();

    if (error) {
      throw error;
    }

    return data as Organizer[];
  },

  async createMultipleWithUsers(
    organizationId: string,
    organizers: OrganizerFormData[],
    authUserIds: string[],
  ): Promise<CreateWithUserResult[]> {
    if (organizers.length !== authUserIds.length) {
      throw new Error('Number of organizers must match number of auth user IDs');
    }

    const results: CreateWithUserResult[] = [];

    for (let i = 0; i < organizers.length; i++) {
      const organizer = organizers[i];
      const authUserId = authUserIds[i];

      try {
        const result = await this.createWithUser(organizationId, organizer, authUserId);
        results.push(result);
      } catch (error) {
        console.error(`Error creating organizer ${i + 1}:`, error);
        for (const result of results) {
          await this.delete(result.organizer.id);
        }
        throw error;
      }
    }

    return results;
  },

  async enforceActivationLimit(id: string): Promise<void> {
    const { data: currentOrganizer, error: fetchError } = await supabase
      .from('users')
      .select('organization_id, status')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (fetchError) {
      console.error('Error fetching current organizer from users table:', fetchError);
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (currentOrganizer.status !== 'active') {
      const limitCheck = await this.canAddOrganizer(currentOrganizer.organization_id);
      if (!limitCheck.canAdd) {
        throw new Error(limitCheck.reason || 'Organizer limiet bereikt');
      }
    }
  },

  async propagateStatusToUser(email: string, formData: Partial<OrganizerFormData>): Promise<void> {
    const { error: userUpdateError } = await supabase
      .from('users')
      .update({
        status: formData.status,
        first_name: formData.first_name,
        last_name: formData.last_name,
        updated_at: new Date().toISOString(),
      })
      .eq('email', email);

    if (userUpdateError) {
      console.error('Error updating corresponding user:', userUpdateError);
    }
  },

  async update(id: string, formData: Partial<OrganizerFormData>): Promise<Organizer> {
    if (formData.status === 'active') {
      await this.enforceActivationLimit(id);
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        first_name: formData.first_name,
        last_name: formData.last_name,
        email: formData.email,
        mobile: formData.mobile,
        status: formData.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .contains('role', ['organizer'])
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    if (formData.status && data) {
      await this.propagateStatusToUser(data.email, formData);
    }

    return data as Organizer;
  },

  async delete(id: string): Promise<void> {
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, email, auth_user_id, role, organization_id')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (fetchError) {
      console.error('Error fetching organizer for deletion from users table:', fetchError);
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (!user) {
      throw new Error('Organizer not found');
    }

    const currentRoles = Array.isArray(user.role) ? user.role : [user.role];
    const hasMultipleRoles = currentRoles.length > 1;

    if (hasMultipleRoles) {
      await removeOrganizerRole(id, currentRoles);
    } else {
      await deleteOrganizerUserRecord(id);
    }
  },
};
