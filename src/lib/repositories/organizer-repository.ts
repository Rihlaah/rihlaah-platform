import { supabase } from '@/lib/supabase/client';

import { subscriptionPlanService } from './subscription-repository';

import type { Organisator, OrganisatorFormData } from '@/lib/types';

// ============================================================
// Organizer Repository
// Extracted from lib/database.ts — organisatorService
// ============================================================

async function fetchActiveOrganisatorCount(organisatieId: string): Promise<number> {
  const { count, error } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organisatie_id', organisatieId)
    .contains('role', ['organisator'])
    .eq('status', 'actief');

  if (error) {
    console.error('Supabase error getting organisators count from users table:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  return count || 0;
}

async function checkOrganisatorLimit(
  organisatieId: string,
): Promise<{ canAdd: boolean; reason: string | null }> {
  const currentCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);
  const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId);

  if (!limits) {
    return {
      canAdd: false,
      reason: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.',
    };
  }

  if (limits.maxOrganisatoren === -1) {
    return { canAdd: true, reason: null };
  }

  if (currentCount >= limits.maxOrganisatoren) {
    return {
      canAdd: false,
      reason: `Uw huidige abonnementsplan staat maximaal ${limits.maxOrganisatoren} organisator(en) toe. U heeft momenteel ${currentCount} actieve organisator(en). Neem contact op met uw accountmanager om uw abonnement te upgraden.`,
    };
  }

  return { canAdd: true, reason: null };
}

interface CreateWithUserResult {
  organisator: Organisator;
  user: Organisator;
}

async function updateExistingUserWithOrganisatorRole(
  existingUser: { id: string; role: string | string[] },
  formData: OrganisatorFormData,
): Promise<Organisator> {
  const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role];
  const updatedRoles = currentRoles.includes('organisator')
    ? currentRoles
    : [...currentRoles, 'organisator'];

  const { data: updatedUser, error: updateError } = await supabase
    .from('users')
    .update({
      role: updatedRoles,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      mobiel: formData.mobiel,
      status: formData.status as 'actief' | 'inactief' | 'pending',
      updated_at: new Date().toISOString(),
    })
    .eq('id', existingUser.id)
    .select()
    .single();

  if (updateError) {
    console.error('Error updating user account:', updateError);
    throw new Error(`Failed to update user account: ${updateError.message}`);
  }

  return updatedUser as Organisator;
}

interface NewUserOptions {
  organisatieId: string;
  formData: OrganisatorFormData;
  authUserId: string;
  createdBy?: string;
}

export interface CreateWithUserParams {
  organisatieId: string;
  formData: OrganisatorFormData;
  authUserId: string;
  createdBy?: string;
}

async function createNewUserWithOrganisatorRole(options: NewUserOptions): Promise<Organisator> {
  const { organisatieId, formData, authUserId, createdBy } = options;
  const userData = {
    auth_user_id: authUserId,
    email: formData.email,
    voornaam: formData.voornaam,
    achternaam: formData.achternaam,
    mobiel: formData.mobiel,
    role: ['organisator'] as const,
    organisatie_id: organisatieId,
    status: formData.status as 'actief' | 'inactief' | 'pending',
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

  return newUser as Organisator;
}

async function enforceExcessDeactivations(
  organisatieId: string,
  excessCount: number,
): Promise<{ deactivated: number; message: string; deactivatedEmails: string[] }> {
  const { data: activeOrganisators, error: fetchError } = await supabase
    .from('users')
    .select('id, voornaam, achternaam, email, created_at')
    .eq('organisatie_id', organisatieId)
    .contains('role', ['organisator'])
    .eq('status', 'actief')
    .order('created_at', { ascending: false });

  if (fetchError) {
    console.error('Error fetching active organisators:', fetchError);
    throw new Error(`Database error: ${fetchError.message}`);
  }

  if (!activeOrganisators || activeOrganisators.length === 0) {
    return {
      deactivated: 0,
      message: 'Geen actieve organisatoren gevonden',
      deactivatedEmails: [],
    };
  }

  const organisatorsToDeactivate = activeOrganisators.slice(0, excessCount);
  let deactivatedCount = 0;
  const deactivatedEmails: string[] = [];

  for (const organisator of organisatorsToDeactivate) {
    const { error: userError } = await supabase
      .from('users')
      .update({ status: 'inactief', updated_at: new Date().toISOString() })
      .eq('id', organisator.id)
      .contains('role', ['organisator']);

    if (userError) {
      console.error(`Error deactivating user for ${organisator.email}:`, userError);
    } else {
      deactivatedCount++;
      deactivatedEmails.push(organisator.email);
    }
  }

  const message =
    deactivatedCount > 0
      ? `${deactivatedCount} organisator(en) automatisch op inactief gezet vanwege abonnementsplan limiet: ${deactivatedEmails.join(', ')}`
      : 'Geen organisatoren gedeactiveerd';

  return { deactivated: deactivatedCount, message, deactivatedEmails };
}

async function removeOrganisatorRole(userId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organisator');

  const { error: updateError } = await supabase
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (updateError) {
    console.error('Error updating user roles:', updateError);
    throw new Error(`Database error: ${updateError.message}`);
  }
}

async function deleteOrganisatorUserRecord(userId: string): Promise<void> {
  const { error: deleteError } = await supabase.from('users').delete().eq('id', userId);

  if (deleteError) {
    console.error('Error deleting organisator from users table:', deleteError);
    throw new Error(`Database error: ${deleteError.message}`);
  }
}

export const organisatorService = {
  async getByOrganisatieId(organisatieId: string): Promise<Organisator[]> {
    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .contains('role', ['organisator'])
      .order('created_at', { ascending: false });

    if (usersError) {
      console.error('Error fetching organisators from users table:', usersError);
      throw usersError;
    }

    return (usersData || []) as Organisator[];
  },

  async getById(id: string): Promise<Organisator> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .contains('role', ['organisator'])
      .single();

    if (error) {
      console.error('Supabase error getting organisator from users table:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organisator;
  },

  async getActiveCountByOrganisatieId(organisatieId: string): Promise<number> {
    return fetchActiveOrganisatorCount(organisatieId);
  },

  async canAddOrganisator(
    organisatieId: string,
  ): Promise<{ canAdd: boolean; reason: string | null }> {
    try {
      return await checkOrganisatorLimit(organisatieId);
    } catch (error) {
      console.error('Error checking organisator limit:', error);
      return {
        canAdd: false,
        reason: 'Er is een fout opgetreden bij het controleren van de limiet. Probeer het opnieuw.',
      };
    }
  },

  async enforceOrganisatorLimits(
    organisatieId: string,
  ): Promise<{ deactivated: number; message: string; deactivatedEmails?: string[] }> {
    try {
      const currentCount = await this.getActiveCountByOrganisatieId(organisatieId);
      const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId);

      if (!limits) {
        return { deactivated: 0, message: 'Geen actief abonnementsplan gevonden' };
      }

      if (limits.maxOrganisatoren === -1) {
        return { deactivated: 0, message: 'Onbeperkt aantal organisatoren toegestaan' };
      }

      if (currentCount <= limits.maxOrganisatoren) {
        return { deactivated: 0, message: 'Binnen de limiet' };
      }

      const excessCount = currentCount - limits.maxOrganisatoren;
      return enforceExcessDeactivations(organisatieId, excessCount);
    } catch (error) {
      console.error('Error enforcing organisator limits:', error);
      throw new Error(
        `Database error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { cause: error },
      );
    }
  },

  async create(organisatieId: string, formData: OrganisatorFormData): Promise<Organisator> {
    const organisatorData = {
      organisatie_id: organisatieId,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      email: formData.email,
      mobiel: formData.mobiel,
      status: formData.status as 'actief' | 'inactief' | 'pending',
    };

    const { data, error } = await supabase
      .from('organisators')
      .insert(organisatorData)
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating organisator:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organisator;
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async createWithUser(
    organisatieId: string,
    formData: OrganisatorFormData,
    authUserId: string,
    createdBy?: string | null,
    skipLimitCheck?: boolean,
  ): Promise<CreateWithUserResult> {
    if (!skipLimitCheck) {
      try {
        const limitCheck = await this.canAddOrganisator(organisatieId);
        if (!limitCheck.canAdd) {
          throw new Error(limitCheck.reason || 'Organisator limiet bereikt');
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
      .eq('organisatie_id', organisatieId)
      .maybeSingle();

    const user = existingUser
      ? await updateExistingUserWithOrganisatorRole(existingUser, formData)
      : await createNewUserWithOrganisatorRole({
          organisatieId,
          formData,
          authUserId,
          createdBy: createdBy ?? undefined,
        });

    return { organisator: user, user };
  },

  async createMultiple(
    organisatieId: string,
    organisators: OrganisatorFormData[],
  ): Promise<Organisator[]> {
    const organisatorData = organisators.map((org) => ({
      organisatie_id: organisatieId,
      voornaam: org.voornaam,
      achternaam: org.achternaam,
      email: org.email,
      mobiel: org.mobiel,
      status: org.status as 'actief' | 'inactief' | 'pending',
    }));

    const { data, error } = await supabase.from('organisators').insert(organisatorData).select();

    if (error) {
      throw error;
    }

    return data as Organisator[];
  },

  async createMultipleWithUsers(
    organisatieId: string,
    organisators: OrganisatorFormData[],
    authUserIds: string[],
  ): Promise<CreateWithUserResult[]> {
    if (organisators.length !== authUserIds.length) {
      throw new Error('Number of organisators must match number of auth user IDs');
    }

    const results: CreateWithUserResult[] = [];

    for (let i = 0; i < organisators.length; i++) {
      const organisator = organisators[i];
      const authUserId = authUserIds[i];

      try {
        const result = await this.createWithUser(organisatieId, organisator, authUserId);
        results.push(result);
      } catch (error) {
        console.error(`Error creating organisator ${i + 1}:`, error);
        for (const result of results) {
          await this.delete(result.organisator.id);
        }
        throw error;
      }
    }

    return results;
  },

  async enforceActivationLimit(id: string): Promise<void> {
    const { data: currentOrganisator, error: fetchError } = await supabase
      .from('users')
      .select('organisatie_id, status')
      .eq('id', id)
      .contains('role', ['organisator'])
      .single();

    if (fetchError) {
      console.error('Error fetching current organisator from users table:', fetchError);
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (currentOrganisator.status !== 'actief') {
      const limitCheck = await this.canAddOrganisator(currentOrganisator.organisatie_id);
      if (!limitCheck.canAdd) {
        throw new Error(limitCheck.reason || 'Organisator limiet bereikt');
      }
    }
  },

  async propagateStatusToUser(
    email: string,
    formData: Partial<OrganisatorFormData>,
  ): Promise<void> {
    const { error: userUpdateError } = await supabase
      .from('users')
      .update({
        status: formData.status,
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        updated_at: new Date().toISOString(),
      })
      .eq('email', email);

    if (userUpdateError) {
      console.error('Error updating corresponding user:', userUpdateError);
    }
  },

  async update(id: string, formData: Partial<OrganisatorFormData>): Promise<Organisator> {
    if (formData.status === 'actief') {
      await this.enforceActivationLimit(id);
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        email: formData.email,
        mobiel: formData.mobiel,
        status: formData.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .contains('role', ['organisator'])
      .select()
      .single();

    if (error) {
      console.error('Supabase update error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    if (formData.status && data) {
      await this.propagateStatusToUser(data.email, formData);
    }

    return data as Organisator;
  },

  async delete(id: string): Promise<void> {
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, email, auth_user_id, role, organisatie_id')
      .eq('id', id)
      .contains('role', ['organisator'])
      .single();

    if (fetchError) {
      console.error('Error fetching organisator for deletion from users table:', fetchError);
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (!user) {
      throw new Error('Organisator not found');
    }

    const currentRoles = Array.isArray(user.role) ? user.role : [user.role];
    const hasMultipleRoles = currentRoles.length > 1;

    if (hasMultipleRoles) {
      await removeOrganisatorRole(id, currentRoles);
    } else {
      await deleteOrganisatorUserRecord(id);
    }
  },
};
